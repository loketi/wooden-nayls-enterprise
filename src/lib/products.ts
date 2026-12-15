/**
 * Catalog helpers: money formatting, discount rules and share-link text.
 *
 * Prices are whole Kenyan shillings in D1. Formatting is done manually instead
 * of with Intl so the server output is identical on every runtime and in tests.
 */

interface PricedProduct {
  name: string;
  price_kes: number;
  old_price_kes: number | null;
}

/** Format an integer amount as `KES 12,500`. */
export function formatKes(amount: number): string {
  if (!Number.isFinite(amount)) return 'KES —';

  const rounded = Math.round(amount);
  const sign = rounded < 0 ? '-' : '';
  const digits = Math.abs(rounded)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, ',');

  return `KES ${sign}${digits}`;
}

/**
 * The old price is shown only when it is strictly higher than the current
 * price, so a stale or equal value never makes a product look discounted.
 */
export function hasDiscount(product: Pick<PricedProduct, 'price_kes' | 'old_price_kes'>): boolean {
  return product.old_price_kes !== null && product.old_price_kes > product.price_kes;
}

/** Stable dialog id used by catalog cards and their modals. */
export function productModalId(product: { id: number }): string {
  return `product-modal-${product.id}`;
}

/** Public share path for a product (also the link-preview page). */
export function productSharePath(slug: string): string {
  return `/p/${slug}/`;
}

/**
 * Pre-filled WhatsApp message for one product. It names the item, its current
 * price and the absolute share URL, because WhatsApp cannot attach the photo.
 */
export function productInquiryMessage(
  product: Pick<PricedProduct, 'name' | 'price_kes'>,
  shareUrl: string,
): string {
  return (
    `Hello Wooden Nayls Enterprise, I would like to ask about "${product.name}" ` +
    `at ${formatKes(product.price_kes)}. Here is the item: ${shareUrl}`
  );
}
