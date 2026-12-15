/**
 * Shared site facts. Copy comes from AGENTS.md section 4 and must stay in one
 * place so the header, footer, pages and structured data cannot drift.
 */

export const SITE = {
  name: 'Wooden Nayls Enterprise',
  shortName: 'Wooden Nayls',
  proprietor: 'Vijay K. Bhudia',
  description:
    'Carpentry, fabrication and supplies for homes and businesses in Athi River and the surrounding areas.',
  email: 'sales.woodennayls@gmail.com',
  phone: {
    display: '+254 737 786 390',
    href: 'tel:+254737786390',
  },
  whatsapp: '254737786390',
  address: {
    line1: 'Opposite Top Tank',
    line2: 'Athi River, Machakos, Kenya',
  },
} as const;

/** Public map search. No postal code is used anywhere on the site. */
export const MAP_URL = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
  `${SITE.name}, ${SITE.address.line1}, ${SITE.address.line2}`,
)}`;

export const NAV_ITEMS = [
  { label: 'Home', href: '/' },
  { label: 'About', href: '/about/' },
  { label: 'Services', href: '/services/' },
  { label: 'Projects', href: '/projects/' },
  { label: 'Catalog', href: '/catalog/' },
  { label: 'Gallery', href: '/gallery/' },
  { label: 'Contact', href: '/contact/' },
] as const;

/**
 * The four service groups from AGENTS.md section 4. The public pages and the
 * LocalBusiness structured data both read from this list.
 */
export const SERVICES = [
  {
    id: 'carpentry-joinery',
    tag: 'Joinery',
    name: 'Carpentry and joinery',
    summary:
      'Custom kitchen cabinets, wardrobes, doors and general woodwork, measured, made and fitted for your space.',
    detail:
      'We measure the space, agree the design, then build it in our workshop and fit it on site. That is how a kitchen, wardrobe or counter ends up looking like it was always meant to be there.',
    items: [
      'Kitchen cabinets, counters and breakfast bars',
      'Built-in wardrobes and storage',
      'Doors, frames and general joinery',
      'Shelving, display units and one-off pieces',
    ],
  },
  {
    id: 'metal-glass',
    tag: 'Fabrication',
    name: 'Metal and glass fabrication',
    summary:
      'Aluminium windows, doors and office partitions, steel fabrication, frameless glass and canvas roof work.',
    detail:
      'Aluminium and steel work needs clean lines and solid fixing. We fabricate to size, so windows, partitions and gates sit square, close smoothly and keep looking neat.',
    items: [
      'Aluminium windows and sliding doors',
      'Office and shop partitions',
      'Steel gates, grilles and general fabrication',
      'Frameless glass and canvas roof work',
    ],
  },
  {
    id: 'interior-works',
    tag: 'Interiors',
    name: 'Interior work',
    summary:
      'Gypsum partitions and ceilings, plus acoustic ceilings for rooms that need to be quieter and easier to use.',
    detail:
      'A good ceiling or partition changes how a room feels. We build gypsum and acoustic systems that are straight, neat and ready for the final finish.',
    items: ['Gypsum partitions', 'Gypsum ceilings', 'Acoustic ceiling systems'],
  },
  {
    id: 'supplies',
    tag: 'Supplies',
    name: 'Hardware, tiles and security supplies',
    summary:
      'Hardware and safety items, tiles and sanitary ware, and CCTV cameras with the related materials.',
    detail:
      'We also supply the materials that go with the work. If you are fitting out a home, shop or site, ask us what is in stock and we will help you get the right quantity.',
    items: [
      'Hardware and safety equipment',
      'Tiles and sanitary ware',
      'CCTV cameras and related materials',
    ],
  },
] as const;

export const DEFAULT_WHATSAPP_MESSAGE =
  'Hello Wooden Nayls Enterprise, I would like to ask about your services.';

export function whatsappUrl(message: string = DEFAULT_WHATSAPP_MESSAGE): string {
  return `https://wa.me/${SITE.whatsapp}?text=${encodeURIComponent(message)}`;
}
