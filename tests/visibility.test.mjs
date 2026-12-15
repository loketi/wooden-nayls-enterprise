import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  filterPubliclyVisible,
  isPubliclyVisible,
  parsePublishAt,
} from '../src/lib/visibility.ts';

const NOW = new Date('2026-12-12T12:00:00.000Z');
const PAST = '2026-12-12T11:59:59.000Z';
const FUTURE = '2026-12-12T12:00:01.000Z';

describe('isPubliclyVisible', () => {
  it('shows published items, whether or not a publish date is set', () => {
    assert.equal(
      isPubliclyVisible({ publish_state: 'published', publish_at: null }, NOW),
      true,
    );
    assert.equal(
      isPubliclyVisible({ publish_state: 'published', publish_at: FUTURE }, NOW),
      true,
    );
  });

  it('hides drafts', () => {
    assert.equal(isPubliclyVisible({ publish_state: 'draft', publish_at: null }, NOW), false);
    assert.equal(
      isPubliclyVisible({ publish_state: 'draft', publish_at: PAST }, NOW),
      false,
    );
  });

  it('shows scheduled items whose UTC time has passed', () => {
    assert.equal(
      isPubliclyVisible({ publish_state: 'scheduled', publish_at: PAST }, NOW),
      true,
    );
  });

  it('hides scheduled items whose UTC time is still in the future', () => {
    assert.equal(
      isPubliclyVisible({ publish_state: 'scheduled', publish_at: FUTURE }, NOW),
      false,
    );
  });

  it('shows a scheduled item exactly at its publish time', () => {
    assert.equal(
      isPubliclyVisible(
        { publish_state: 'scheduled', publish_at: NOW.toISOString() },
        NOW,
      ),
      true,
    );
  });

  it('hides archived items', () => {
    assert.equal(
      isPubliclyVisible({ publish_state: 'archived', publish_at: PAST }, NOW),
      false,
    );
  });

  it('fails closed for missing or malformed scheduled dates', () => {
    assert.equal(isPubliclyVisible({ publish_state: 'scheduled', publish_at: null }, NOW), false);
    assert.equal(
      isPubliclyVisible({ publish_state: 'scheduled', publish_at: 'not-a-date' }, NOW),
      false,
    );
  });

  it('accepts epoch milliseconds as "now"', () => {
    assert.equal(
      isPubliclyVisible({ publish_state: 'scheduled', publish_at: PAST }, NOW.getTime()),
      true,
    );
  });
});

describe('filterPubliclyVisible', () => {
  it('keeps only the rows that are public at the given time', () => {
    const rows = [
      { id: 'published', publish_state: 'published', publish_at: null },
      { id: 'scheduled-past', publish_state: 'scheduled', publish_at: PAST },
      { id: 'scheduled-future', publish_state: 'scheduled', publish_at: FUTURE },
      { id: 'draft', publish_state: 'draft', publish_at: null },
      { id: 'archived', publish_state: 'archived', publish_at: PAST },
    ];

    assert.deepEqual(
      filterPubliclyVisible(rows, NOW).map((row) => row.id),
      ['published', 'scheduled-past'],
    );
  });
});

describe('parsePublishAt', () => {
  it('returns epoch milliseconds for valid UTC timestamps', () => {
    assert.equal(parsePublishAt(PAST), Date.parse(PAST));
  });

  it('returns null for empty or invalid values', () => {
    assert.equal(parsePublishAt(null), null);
    assert.equal(parsePublishAt(''), null);
    assert.equal(parsePublishAt('2026-13-40T99:99:99Z'), null);
    assert.equal(parsePublishAt('2026-12-12T12:00:00'), null);
    assert.equal(parsePublishAt('2026-12-12T15:00:00+03:00'), null);
  });
});
