import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { adminHostBlockedReason } from '../src/lib/admin-host.ts';

const DEMO_SITE = 'https://wooden-nayls-enterprise.pshangwe.workers.dev';

describe('adminHostBlockedReason (demo)', () => {
  it('allows the exact SITE_URL host', () => {
    assert.equal(
      adminHostBlockedReason('wooden-nayls-enterprise.pshangwe.workers.dev', 'demo', DEMO_SITE),
      null,
    );
  });

  it('allows the exact host case-insensitively (port is ignored by URL.hostname)', () => {
    assert.equal(
      adminHostBlockedReason('WOODEN-NAYLS-ENTERPRISE.PSHANGWE.WORKERS.DEV', 'demo', DEMO_SITE),
      null,
    );
  });

  it('blocks a version/preview host even though SITE_URL is on workers.dev', () => {
    assert.equal(
      adminHostBlockedReason('abc123.wooden-nayls-enterprise.pshangwe.workers.dev', 'demo', DEMO_SITE),
      'host-not-allowed',
    );
  });
});

describe('adminHostBlockedReason (production)', () => {
  it('allows the exact SITE_URL host', () => {
    assert.equal(
      adminHostBlockedReason('woodennayls.co.ke', 'production', 'https://woodennayls.co.ke'),
      null,
    );
  });

  it('blocks any workers.dev host in production', () => {
    assert.equal(
      adminHostBlockedReason('wooden-nayls-enterprise.pshangwe.workers.dev', 'production', 'https://woodennayls.co.ke'),
      'workers-dev-host',
    );
    assert.equal(
      adminHostBlockedReason('abc123.wooden-nayls-enterprise.pshangwe.workers.dev', 'production', 'https://woodennayls.co.ke'),
      'workers-dev-host',
    );
  });
});
