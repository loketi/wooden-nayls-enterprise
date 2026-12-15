#!/usr/bin/env node
/**
 * Backup helper for Wooden Nayls Enterprise (AGENTS.md).
 *
 * - Exports D1 (remote) to a SQL file via Wrangler.
 * - Lists R2 object keys and optionally downloads them via Wrangler.
 *
 * This script does NOT delete anything. It writes into ./backups/<env>/<timestamp>/.
 *
 * Usage:
 *   node scripts/backup.mjs --env demo
 *   node scripts/backup.mjs --env production
 *   node scripts/backup.mjs --env demo --with-media
 *   node scripts/backup.mjs --env demo --with-media --limit 200
 */

import { execFile } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

function arg(name, fallback = undefined) {
  const idx = process.argv.indexOf(`--${name}`);
  if (idx === -1) return fallback;
  const val = process.argv[idx + 1];
  if (!val || val.startsWith('--')) return true;
  return val;
}

const envName = String(arg('env', '')).trim();
if (!['demo', 'production'].includes(envName)) {
  console.error('Usage: node scripts/backup.mjs --env demo|production [--with-media] [--limit N]');
  process.exit(2);
}

const withMedia = Boolean(arg('with-media', false));
const limit = Number(arg('limit', '5000'));
const stamp = new Date().toISOString().replace(/[:.]/g, '-');
const outDir = path.resolve('backups', envName, stamp);

const config = {
  demo: { dbName: 'wooden-nayls-demo', bucket: 'wooden-nayls-media-demo' },
  production: { dbName: 'wooden-nayls-production', bucket: 'wooden-nayls-media-production' },
}[envName];

async function run(cmd, args, opts = {}) {
  const { stdout, stderr } = await execFileAsync(cmd, args, { cwd: process.cwd(), maxBuffer: 20 * 1024 * 1024, ...opts });
  return { stdout, stderr };
}

async function main() {
  await mkdir(outDir, { recursive: true });
  console.log(`Backup folder: ${outDir}`);

  // 1) D1 export (remote)
  const dbFile = path.join(outDir, `${config.dbName}.sql`);
  console.log(`Exporting D1 (${envName}) -> ${dbFile}`);
  // --remote exports the deployed DB. --skip-confirmation avoids interactive prompts.
  await run('npx', ['wrangler', 'd1', 'export', config.dbName, '--remote', '--env', envName, '--output', dbFile, '--skip-confirmation']);
  console.log('D1 export complete.');

  // 2) R2 listing
  // Wrangler has no "list objects" subcommand; use the Cloudflare API via wrangler's r2? Not available.
  // We use `wrangler r2 bucket` has no list-objects; instead use S3-compatible listing via `wrangler` is not supported.
  // Practical fallback: record the bucket name and instruct operator to use Cloudflare dashboard or rclone/S3 API.
  // BUT we can attempt `npx wrangler r2 object get` only when keys known. So we write a manifest note.
  const manifest = {
    env: envName,
    createdAt: new Date().toISOString(),
    d1: { database: config.dbName, exportFile: path.basename(dbFile) },
    r2: {
      bucket: config.bucket,
      note: 'Wrangler CLI does not currently provide an object-list command. Use Cloudflare Dashboard (R2 bucket objects) or an S3-compatible tool (rclone/aws cli with R2 credentials) to list/copy objects. This backup includes the D1 export; media keys are stored in D1 media.r2_key/thumb_r2_key/og_r2_key.',
      suggestedListCommand: `# With rclone configured for Cloudflare R2 (see README):\n# rclone ls r2:${config.bucket} > r2-objects.txt\n# rclone copy r2:${config.bucket} ./media`,
      suggestedCopyCommand: `# rclone copy r2:${config.bucket} ${path.join(outDir, 'media')}`,
    },
    withMedia,
  };

  // If --with-media, attempt to extract keys from D1 export and download via wrangler r2 object get.
  if (withMedia) {
    console.log('Reading media keys from D1 export...');
    const { readFile } = await import('node:fs/promises');
    const sql = await readFile(dbFile, 'utf8');
    const keyRe = /'(projects\/[^']+|products\/[^']+|demo\/sample\/[^']+)'/g;
    const keys = Array.from(new Set(Array.from(sql.matchAll(keyRe), (m) => m[1]))).slice(0, limit);
    manifest.r2.keysFound = keys.length;
    await writeFile(path.join(outDir, 'r2-keys.json'), JSON.stringify(keys, null, 2));
    console.log(`Found ${keys.length} media keys. Downloading (this may take a while)...`);
    let okCount = 0;
    let failCount = 0;
    for (const key of keys) {
      const dest = path.join(outDir, 'media', key);
      await mkdir(path.dirname(dest), { recursive: true });
      try {
        await run('npx', ['wrangler', 'r2', 'object', 'get', `${config.bucket}/${key}`, '--file', dest, '--remote', '--env', envName]);
        okCount++;
        if (okCount % 25 === 0) console.log(`  downloaded ${okCount}/${keys.length}`);
      } catch (err) {
        failCount++;
        console.warn(`  WARN could not download ${key}: ${err?.message ?? err}`);
      }
    }
    manifest.r2.downloaded = okCount;
    manifest.r2.failed = failCount;
    console.log(`Media download complete. ok=${okCount} failed=${failCount}`);
  }

  await writeFile(path.join(outDir, 'backup-manifest.json'), JSON.stringify(manifest, null, 2));
  console.log('Backup manifest written.');
  console.log('Done.');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
