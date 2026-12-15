/**
 * Cloudflare Access JWT verification (AGENTS.md security rule 1).
 *
 * Access protects /admin/* and /api/admin/* at the edge, but the Worker must
 * not trust that alone: every admin request is checked here as well. We verify
 * the RS256 signature against the team's published JWKS, then the issuer,
 * audience and expiry. Anything missing or unexpected fails closed.
 *
 * This module is deliberately free of Cloudflare-specific imports so it can be
 * unit-tested in Node. The caller supplies the config and, in tests, a JWKS
 * fetcher.
 */

export interface AccessConfig {
  /** Origin of the team domain, for example https://example.cloudflareaccess.com */
  teamDomain: string;
  /** Application Audience (AUD) tag from the Access application. */
  audience: string;
}

export interface AccessIdentity {
  email: string;
  subject: string | null;
  /** Unix seconds, from the verified token. */
  expiresAt: number;
}

export type AccessVerification =
  | { ok: true; identity: AccessIdentity }
  | { ok: false; reason: string };

export interface AccessVerifyOptions {
  /** Current time in milliseconds. Tests pass a fixed clock. */
  now?: number;
  /** Override the JWKS request, used by tests. */
  fetchJwks?: (url: string) => Promise<unknown>;
  /** Allowed clock skew in seconds (default 60). */
  clockToleranceSeconds?: number;
}

interface AccessJwk extends JsonWebKey {
  kid?: string;
  alg?: string;
  use?: string;
}

interface AccessClaims {
  iss?: unknown;
  aud?: unknown;
  exp?: unknown;
  nbf?: unknown;
  iat?: unknown;
  email?: unknown;
  sub?: unknown;
}

interface AccessHeader {
  alg?: unknown;
  kid?: unknown;
  typ?: unknown;
}

const JWKS_TTL_MS = 10 * 60 * 1000;
const MAX_TOKEN_LENGTH = 12_000;

let jwksCache: { teamDomain: string; keys: AccessJwk[]; expiresAt: number } | null = null;

/**
 * Normalise `ACCESS_TEAM_DOMAIN` into an https origin. Returns null for values
 * that are not a bare Cloudflare Access team domain.
 */
export function normalizeTeamDomain(raw: string | null | undefined): string | null {
  const value = raw?.trim().replace(/\/+$/, '');
  if (!value) return null;

  const withScheme = /^https?:\/\//i.test(value) ? value : `https://${value}`;

  let url: URL;
  try {
    url = new URL(withScheme);
  } catch {
    return null;
  }

  if (url.protocol !== 'https:') return null;
  if (url.username || url.password || url.search || url.hash) return null;
  if (url.pathname !== '/' && url.pathname !== '') return null;

  return url.origin;
}

/** Build a usable config, or null when either value is missing or malformed. */
export function normalizeAccessConfig(
  teamDomain: string | null | undefined,
  audience: string | null | undefined,
): AccessConfig | null {
  const normalizedDomain = normalizeTeamDomain(teamDomain);
  const normalizedAudience = audience?.trim();
  if (!normalizedDomain || !normalizedAudience) return null;

  // AUD tags are hexadecimal strings. Reject obvious junk so a typo cannot
  // silently match a token claim.
  if (!/^[A-Za-z0-9_-]{16,128}$/.test(normalizedAudience)) return null;

  return { teamDomain: normalizedDomain, audience: normalizedAudience };
}

/** Access logout URL for the team domain. */
export function accessLogoutUrl(teamDomain: string): string {
  return `${teamDomain}/cdn-cgi/access/logout`;
}

/** Verify the token in the `Cf-Access-Jwt-Assertion` header. */
export async function verifyAccessJwt(
  token: string,
  config: AccessConfig,
  options: AccessVerifyOptions = {},
): Promise<AccessVerification> {
  if (!token || token.length > MAX_TOKEN_LENGTH) {
    return { ok: false, reason: 'missing or oversized token' };
  }

  const parts = token.split('.');
  if (parts.length !== 3) {
    return { ok: false, reason: 'malformed token' };
  }

  const [encodedHeader, encodedPayload, encodedSignature] = parts;
  if (!encodedHeader || !encodedPayload || !encodedSignature) {
    return { ok: false, reason: 'malformed token' };
  }

  const header = decodeJson<AccessHeader>(encodedHeader);
  if (!header || header.alg !== 'RS256' || typeof header.kid !== 'string' || !header.kid) {
    return { ok: false, reason: 'unexpected signing algorithm' };
  }

  const claims = decodeJson<AccessClaims>(encodedPayload);
  if (!claims) {
    return { ok: false, reason: 'unreadable claims' };
  }

  const nowSeconds = Math.floor((options.now ?? Date.now()) / 1000);
  const tolerance = Math.max(0, options.clockToleranceSeconds ?? 60);

  if (claims.iss !== config.teamDomain) {
    return { ok: false, reason: 'issuer mismatch' };
  }

  if (!audienceMatches(claims.aud, config.audience)) {
    return { ok: false, reason: 'audience mismatch' };
  }

  if (typeof claims.exp !== 'number' || !Number.isFinite(claims.exp)) {
    return { ok: false, reason: 'missing expiry' };
  }
  if (claims.exp <= nowSeconds - tolerance) {
    return { ok: false, reason: 'token expired' };
  }

  if (claims.nbf !== undefined) {
    if (typeof claims.nbf !== 'number' || claims.nbf > nowSeconds + tolerance) {
      return { ok: false, reason: 'token not valid yet' };
    }
  }

  if (claims.iat !== undefined) {
    if (typeof claims.iat !== 'number' || claims.iat > nowSeconds + tolerance) {
      return { ok: false, reason: 'token issued in the future' };
    }
  }

  if (typeof claims.email !== 'string' || !claims.email.trim()) {
    return { ok: false, reason: 'missing email claim' };
  }

  let key = await findSigningKey(config, header.kid, options, false);
  if (!key) {
    // A key may have rotated since the cached JWKS was fetched.
    key = await findSigningKey(config, header.kid, options, true);
  }
  if (!key) {
    return { ok: false, reason: 'unknown signing key' };
  }

  let cryptoKey: CryptoKey;
  try {
    cryptoKey = await crypto.subtle.importKey(
      'jwk',
      key,
      { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
      false,
      ['verify'],
    );
  } catch {
    return { ok: false, reason: 'unusable signing key' };
  }

  let signatureValid: boolean;
  try {
    const signature = decodeBase64Url(encodedSignature);
    const data = new TextEncoder().encode(`${encodedHeader}.${encodedPayload}`);
    signatureValid = await crypto.subtle.verify(
      { name: 'RSASSA-PKCS1-v1_5' },
      cryptoKey,
      signature as BufferSource,
      data as BufferSource,
    );
  } catch {
    return { ok: false, reason: 'signature mismatch' };
  }

  if (!signatureValid) {
    return { ok: false, reason: 'signature mismatch' };
  }

  return {
    ok: true,
    identity: {
      email: claims.email.trim(),
      subject: typeof claims.sub === 'string' ? claims.sub : null,
      expiresAt: claims.exp,
    },
  };
}

async function findSigningKey(
  config: AccessConfig,
  kid: string,
  options: AccessVerifyOptions,
  forceRefresh: boolean,
): Promise<AccessJwk | null> {
  let keys: AccessJwk[];
  try {
    keys = await loadJwks(config, options, forceRefresh);
  } catch {
    return null;
  }

  return keys.find((key) => key.kid === kid) ?? null;
}

async function loadJwks(
  config: AccessConfig,
  options: AccessVerifyOptions,
  forceRefresh: boolean,
): Promise<AccessJwk[]> {
  const url = `${config.teamDomain}/cdn-cgi/access/certs`;

  if (options.fetchJwks) {
    return readJwks(await options.fetchJwks(url));
  }

  const now = options.now ?? Date.now();
  if (
    !forceRefresh &&
    jwksCache &&
    jwksCache.teamDomain === config.teamDomain &&
    jwksCache.expiresAt > now
  ) {
    return jwksCache.keys;
  }

  const response = await fetch(url, {
    headers: { accept: 'application/json' },
    signal: AbortSignal.timeout(5000),
  });
  if (!response.ok) {
    throw new Error(`JWKS request failed with ${response.status}`);
  }

  const keys = readJwks(await response.json());
  jwksCache = { teamDomain: config.teamDomain, keys, expiresAt: now + JWKS_TTL_MS };
  return keys;
}

function readJwks(body: unknown): AccessJwk[] {
  if (!body || typeof body !== 'object' || !('keys' in body)) {
    throw new Error('JWKS response has no keys');
  }

  const rawKeys = (body as { keys?: unknown }).keys;
  if (!Array.isArray(rawKeys) || rawKeys.length === 0 || rawKeys.length > 10) {
    throw new Error('JWKS response has an unexpected key count');
  }

  const keys: AccessJwk[] = [];
  for (const entry of rawKeys) {
    if (!entry || typeof entry !== 'object') continue;
    const jwk = entry as AccessJwk;

    if (jwk.kty !== 'RSA') continue;
    if (jwk.alg !== undefined && jwk.alg !== 'RS256') continue;
    if (jwk.use !== undefined && jwk.use !== 'sig') continue;
    if (typeof jwk.kid !== 'string' || !jwk.kid) continue;
    if (typeof jwk.n !== 'string' || typeof jwk.e !== 'string') continue;

    keys.push(jwk);
  }

  if (keys.length === 0) {
    throw new Error('JWKS response has no usable RSA keys');
  }

  return keys;
}

function audienceMatches(audience: unknown, expected: string): boolean {
  if (typeof audience === 'string') return audience === expected;
  if (Array.isArray(audience)) {
    return audience.some((value) => typeof value === 'string' && value === expected);
  }
  return false;
}

function decodeJson<T>(segment: string): T | null {
  try {
    const bytes = decodeBase64Url(segment);
    return JSON.parse(new TextDecoder().decode(bytes)) as T;
  } catch {
    return null;
  }
}

function decodeBase64Url(value: string): Uint8Array {
  if (!/^[A-Za-z0-9_-]+$/.test(value)) {
    throw new Error('Not base64url');
  }

  const base64 = value.replace(/-/g, '+').replace(/_/g, '/');
  const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);

  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }

  return bytes;
}
