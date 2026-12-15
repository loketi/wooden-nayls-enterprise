import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  formatKes,
  hasDiscount,
  productInquiryMessage,
  productModalId,
  productSharePath,
} from '../src/lib/products.ts';

describe('formatKes', () => {
  it('formats whole shillings with a thousands separator', () => {
    assert.equal(formatKes(12500), 'KES 12,500');
    assert.equal(formatKes(0), 'KES 0');
    assert.equal(formatKes(1234567), 'KES 1,234,567');
  });
});

describe('hasDiscount', () => {
  it('shows an old price only when it is higher than the current price', () => {
    assert.equal(hasDiscount({ price_kes: 12500, old_price_kes: 15000 }), true);
    assert.equal(hasDiscount({ price_kes: 12500, old_price_kes: 12500 }), false);
    assert.equal(hasDiscount({ price_kes: 12500, old_price_kes: 9000 }), false);
    assert.equal(hasDiscount({ price_kes: 12500, old_price_kes: null }), false);
  });
});

describe('product share helpers', () => {
  it('builds a stable share path and dialog id', () => {
    assert.equal(productSharePath('sample-oak-kitchen-cabinet'), '/p/sample-oak-kitchen-cabinet/');
    assert.equal(productModalId({ id: 42 }), 'product-modal-42');
  });

  it('names the product, price and share URL in the WhatsApp message', () => {
    const shareUrl = 'https://example.com/p/sample-oak-kitchen-cabinet/';
    const message = productInquiryMessage(
      { name: 'Sample — Oak kitchen cabinet', price_kes: 28500 },
      shareUrl,
    );

    assert.match(message, /Sample — Oak kitchen cabinet/);
    assert.match(message, /KES 28,500/);
    assert.match(message, /https:\/\/example\.com\/p\/sample-oak-kitchen-cabinet\//);
  });
});
