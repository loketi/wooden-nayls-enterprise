#!/usr/bin/env node
/**
 * Seed the local demo database (and optionally local R2) with sample content.
 *
 *   npm run seed:demo              replace the sample rows, keep other rows
 *   npm run reset:demo             delete ALL demo content, then seed
 *   npm run seed:demo -- --remote  seed the deployed demo D1/R2 instead
 *
 * Images are generated locally with sharp, uploaded to the demo R2 bucket with
 * Wrangler, and referenced by the media rows. Every image says SAMPLE so nobody
 * mistakes demo content for the client's real work.
 *
 * The script only targets the `demo` environment. Production is never seeded.
 */

import { execFile } from 'node:child_process';
import { mkdir, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

import sharp from 'sharp';

const execFileAsync = promisify(execFile);

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const IMAGE_DIR = path.join(ROOT, '.wrangler', 'demo-seed', 'images');
const SQL_FILE = path.join(ROOT, '.wrangler', 'demo-seed', 'seed.sql');
const DEMO_BUCKET = 'wooden-nayls-media-demo';
const ENVIRONMENT = 'demo';
const REMOTE = process.argv.includes('--remote');
const RESET = process.argv.includes('--reset');

// Palette values from Website Color Scheme (CSS Variables).css. Demo images are
// generated assets, not UI components, but they still use the brand palette.
const PALETTE = {
  primary: '#097BB5',
  primaryDark: '#065B87',
  secondary: '#2CA8E0',
  white: '#FFFFFF',
  dark: '#1A1A1A',
};

const DAY = 24 * 60 * 60 * 1000;
const NOW = Date.now();
const PAST = new Date(NOW - 10 * DAY).toISOString();
const YESTERDAY = new Date(NOW - DAY).toISOString();
const FUTURE = new Date(NOW + 7 * DAY).toISOString();

const categories = [
  {
    slug: 'carpentry-joinery',
    name: 'Carpentry and joinery',
    description: 'Kitchen cabinets, wardrobes, doors and general joinery.',
    position: 1,
  },
  {
    slug: 'metal-glass',
    name: 'Metal and glass fabrication',
    description: 'Aluminium windows, partitions, steel fabrication and frameless glass.',
    position: 2,
  },
  {
    slug: 'interior-works',
    name: 'Interior works',
    description: 'Gypsum partitions, ceilings and acoustic ceiling systems.',
    position: 3,
  },
  {
    slug: 'hardware-safety',
    name: 'Hardware and safety',
    description: 'Tools, fittings, safety boots and protective equipment.',
    position: 4,
  },
  {
    slug: 'tiles-sanitary',
    name: 'Tiles and sanitary ware',
    description: 'Floor and wall tiles, bathroom fittings and sanitary ware.',
    position: 5,
  },
  {
    slug: 'cctv-security',
    name: 'CCTV and security',
    description: 'Cameras, recorders and related security materials.',
    position: 6,
  },
];

const projects = [
  {
    slug: 'sample-athi-river-kitchen',
    title: 'Sample — Athi River kitchen fit-out',
    description:
      'A sample project entry for a family home near Athi River town. The brief covered custom base units, a breakfast counter, soft-close drawers and a wipe-clean finish.\n\nThis is placeholder copy for the demo. Replace it with the real project story, materials and timeline.',
    location: 'Athi River, Machakos',
    progress_status: 'completed',
    publish_state: 'published',
    publish_at: PAST,
    imageWidth: 1200,
    imageHeight: 900,
  },
  {
    slug: 'sample-mlolongo-wardrobe',
    title: 'Sample — Mlolongo wardrobe installation',
    description:
      'A sample built-in wardrobe with three doors, a full-height hanging section and open shelves. The unit was measured, made and fitted on site.\n\nPlaceholder project copy for the demo.',
    location: 'Mlolongo, Machakos',
    progress_status: 'completed',
    publish_state: 'published',
    publish_at: PAST,
    imageWidth: 1200,
    imageHeight: 900,
  },
  {
    slug: 'sample-syokimau-aluminium-windows',
    title: 'Sample — Syokimau aluminium windows',
    description:
      'A sample aluminium window installation for an apartment block, including sliding frames, mosquito mesh and secure locking.\n\nPlaceholder project copy for the demo.',
    location: 'Syokimau, Machakos',
    progress_status: 'completed',
    publish_state: 'published',
    publish_at: PAST,
    imageWidth: 1200,
    imageHeight: 900,
  },
  {
    slug: 'sample-athi-river-office-partitions',
    title: 'Sample — Athi River office partitions',
    description:
      'A sample office fit-out with aluminium and glass partitions that separate meeting rooms without blocking light. Work is shown as in progress for the demo.\n\nPlaceholder project copy.',
    location: 'Athi River, Machakos',
    progress_status: 'in_progress',
    publish_state: 'published',
    publish_at: PAST,
    imageWidth: 1200,
    imageHeight: 900,
  },
  {
    slug: 'sample-kitengela-steel-gate',
    title: 'Sample — Kitengela steel gate',
    description:
      'A sample steel gate with a matching pedestrian door, primed and painted for outdoor use. The design combines steel strength with a clean, simple pattern.\n\nPlaceholder project copy for the demo.',
    location: 'Kitengela, Kajiado',
    progress_status: 'completed',
    publish_state: 'published',
    publish_at: PAST,
    imageWidth: 1200,
    imageHeight: 900,
  },
  {
    slug: 'sample-machakos-gypsum-ceiling',
    title: 'Sample — Machakos gypsum ceiling',
    description:
      'A sample gypsum ceiling with a recessed centre and concealed lighting. The work is shown as in progress while the final finishing is completed.\n\nPlaceholder project copy for the demo.',
    location: 'Machakos town, Machakos',
    progress_status: 'in_progress',
    publish_state: 'published',
    publish_at: PAST,
    imageWidth: 1200,
    imageHeight: 900,
  },
  {
    slug: 'sample-athi-river-cctv',
    title: 'Sample — Athi River shop CCTV',
    description:
      'A sample CCTV plan for a shop entrance, till area and store room. Scheduled for a future date to demonstrate scheduled publishing.\n\nPlaceholder project copy for the demo.',
    location: 'Athi River, Machakos',
    progress_status: 'upcoming',
    publish_state: 'scheduled',
    publish_at: FUTURE,
    imageWidth: 1200,
    imageHeight: 900,
  },
  {
    slug: 'sample-mlolongo-hardware-fitout',
    title: 'Sample — Mlolongo hardware shop fit-out',
    description:
      'A sample shop fit-out with shelving, a service counter and a small storage area. Kept as a draft for the demo.\n\nPlaceholder project copy.',
    location: 'Mlolongo, Machakos',
    progress_status: 'completed',
    publish_state: 'draft',
    publish_at: null,
    imageWidth: 1200,
    imageHeight: 900,
  },
];

const products = [
  {
    slug: 'sample-oak-kitchen-cabinet',
    name: 'Sample — Oak kitchen cabinet',
    description:
      'A sample base cabinet with an oak-effect door, soft-close hinges and one adjustable shelf. Dimensions can be made to suit the space.\n\nPlaceholder product copy for the demo.',
    categorySlug: 'carpentry-joinery',
    price_kes: 28500,
    old_price_kes: 32000,
    publish_state: 'published',
    publish_at: PAST,
  },
  {
    slug: 'sample-three-door-wardrobe',
    name: 'Sample — Three-door wardrobe',
    description:
      'A sample built-in wardrobe with three doors, a hanging rail and two open shelves. Made to measure in the workshop.\n\nPlaceholder product copy for the demo.',
    categorySlug: 'carpentry-joinery',
    price_kes: 42000,
    old_price_kes: null,
    publish_state: 'published',
    publish_at: PAST,
  },
  {
    slug: 'sample-aluminium-sliding-window',
    name: 'Sample — Aluminium sliding window',
    description:
      'A sample two-panel aluminium sliding window with clear glass, a secure lock and an optional mosquito mesh.\n\nPlaceholder product copy for the demo.',
    categorySlug: 'metal-glass',
    price_kes: 18500,
    old_price_kes: 21000,
    publish_state: 'published',
    publish_at: PAST,
  },
  {
    slug: 'sample-frameless-glass-door',
    name: 'Sample — Frameless glass door',
    description:
      'A sample frameless glass door for a shop or office entrance, supplied with floor springs and quality fittings.\n\nPlaceholder product copy for the demo.',
    categorySlug: 'metal-glass',
    price_kes: 36000,
    old_price_kes: null,
    publish_state: 'published',
    publish_at: PAST,
  },
  {
    slug: 'sample-gypsum-ceiling-panel',
    name: 'Sample — Gypsum ceiling panel',
    description:
      'A sample gypsum ceiling panel priced per square metre, including boards, framing and a standard finish.\n\nPlaceholder product copy for the demo.',
    categorySlug: 'interior-works',
    price_kes: 1450,
    old_price_kes: 1750,
    publish_state: 'published',
    publish_at: PAST,
  },
  {
    slug: 'sample-acoustic-ceiling-tile',
    name: 'Sample — Acoustic ceiling tile',
    description:
      'A sample acoustic ceiling tile for offices and meeting rooms, priced per square metre while stocks last.\n\nPlaceholder product copy for the demo.',
    categorySlug: 'interior-works',
    price_kes: 980,
    old_price_kes: null,
    publish_state: 'published',
    publish_at: PAST,
  },
  {
    slug: 'sample-safety-boots',
    name: 'Sample — Safety boots',
    description:
      'A sample pair of steel-toe safety boots with a oil-resistant sole, suitable for workshop and site work.\n\nPlaceholder product copy for the demo.',
    categorySlug: 'hardware-safety',
    price_kes: 3200,
    old_price_kes: 3800,
    publish_state: 'published',
    publish_at: PAST,
  },
  {
    slug: 'sample-cordless-drill-kit',
    name: 'Sample — Cordless drill kit',
    description:
      'A sample cordless drill kit with two batteries, a charger and a carry case for everyday workshop jobs.\n\nPlaceholder product copy for the demo.',
    categorySlug: 'hardware-safety',
    price_kes: 12500,
    old_price_kes: null,
    publish_state: 'published',
    publish_at: PAST,
  },
  {
    slug: 'sample-floor-tiles',
    name: 'Sample — 60 × 60 cm floor tiles',
    description:
      'A sample box of 60 × 60 cm floor tiles with a matt finish, suitable for living areas, shops and offices.\n\nPlaceholder product copy for the demo.',
    categorySlug: 'tiles-sanitary',
    price_kes: 1250,
    old_price_kes: 1500,
    publish_state: 'published',
    publish_at: PAST,
  },
  {
    slug: 'sample-sanitary-ware-set',
    name: 'Sample — Sanitary ware set',
    description:
      'A sample bathroom set with a close-coupled toilet, pedestal basin and fittings. Scheduled for release yesterday to demonstrate a scheduled item already on the site.\n\nPlaceholder product copy for the demo.',
    categorySlug: 'tiles-sanitary',
    price_kes: 24500,
    old_price_kes: null,
    publish_state: 'scheduled',
    publish_at: YESTERDAY,
  },
  {
    slug: 'sample-four-camera-cctv-kit',
    name: 'Sample — Four-camera CCTV kit',
    description:
      'A sample CCTV kit with four outdoor cameras, a recorder and cabling. Scheduled for a future date, so it is not public yet.\n\nPlaceholder product copy for the demo.',
    categorySlug: 'cctv-security',
    price_kes: 27500,
    old_price_kes: 31000,
    publish_state: 'scheduled',
    publish_at: FUTURE,
  },
  {
    slug: 'sample-heavy-duty-door-lock',
    name: 'Sample — Heavy-duty door lock',
    description:
      'A sample heavy-duty lock for a shop or store room door, supplied with keys and fixings. Kept as a draft for the demo.\n\nPlaceholder product copy.',
    categorySlug: 'hardware-safety',
    price_kes: 2600,
    old_price_kes: null,
    publish_state: 'draft',
    publish_at: null,
  },
];

function sql(value) {
  if (value === null || value === undefined) return 'NULL';
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) throw new Error(`Invalid number in seed data: ${value}`);
    return String(value);
  }
  return `'${String(value).replaceAll("'", "''")}'`;
}

function escapeXml(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
}

function wrapText(value, maxCharacters) {
  const words = value.split(/\s+/);
  const lines = [];
  let line = '';
  for (const word of words) {
    if (!line) {
      line = word;
    } else if (`${line} ${word}`.length <= maxCharacters) {
      line += ` ${word}`;
    } else {
      lines.push(line);
      line = word;
    }
  }
  if (line) lines.push(line);
  return lines;
}

function placeholderSvg({ label, width, height, accent }) {
  const titleLines = wrapText(label.replace(/^Sample — /, ''), width >= 1200 ? 28 : 22);
  const titleSize = width >= 1200 ? 58 : 52;
  const lineHeight = Math.round(titleSize * 1.2);
  const firstLineY = Math.round(height * 0.52);
  const title = titleLines
    .map(
      (line, index) =>
        `<text x="${Math.round(width / 2)}" y="${firstLineY + index * lineHeight}" ` +
        `fill="${PALETTE.white}" font-family="DejaVu Sans, sans-serif" font-size="${titleSize}" ` +
        `font-weight="700" text-anchor="middle">${escapeXml(line)}</text>`,
    )
    .join('');

  const badgeWidth = Math.round(width * 0.25);
  const badgeHeight = Math.round(height * 0.09);
  const badgeX = Math.round((width - badgeWidth) / 2);
  const badgeY = Math.round(height * 0.12);
  const badgeTextY = badgeY + Math.round(badgeHeight * 0.68);

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
  <defs>
    <linearGradient id="background" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="${PALETTE.primaryDark}"/>
      <stop offset="1" stop-color="${accent}"/>
    </linearGradient>
  </defs>
  <rect width="${width}" height="${height}" fill="url(#background)"/>
  <circle cx="${Math.round(width * 0.84)}" cy="${Math.round(height * 0.2)}" r="${Math.round(height * 0.3)}" fill="${PALETTE.secondary}" opacity="0.22"/>
  <circle cx="${Math.round(width * 0.12)}" cy="${Math.round(height * 0.86)}" r="${Math.round(height * 0.24)}" fill="${PALETTE.white}" opacity="0.08"/>
  <rect x="${badgeX}" y="${badgeY}" width="${badgeWidth}" height="${badgeHeight}" rx="${Math.round(badgeHeight / 2)}" fill="${PALETTE.white}"/>
  <text x="${Math.round(width / 2)}" y="${badgeTextY}" fill="${PALETTE.dark}" font-family="DejaVu Sans, sans-serif" font-size="${Math.round(badgeHeight * 0.38)}" font-weight="700" letter-spacing="4" text-anchor="middle">SAMPLE</text>
  ${title}
  <text x="${Math.round(width / 2)}" y="${height - Math.round(height * 0.1)}" fill="${PALETTE.white}" font-family="DejaVu Sans, sans-serif" font-size="${Math.round(titleSize * 0.36)}" text-anchor="middle">Demo placeholder image — Wooden Nayls Enterprise</text>
</svg>`;
}

async function generateImage({ label, width, height, accent, filePath }) {
  await sharp(Buffer.from(placeholderSvg({ label, width, height, accent })))
    .webp({ quality: 82, effort: 4 })
    .toFile(filePath);

  const info = await stat(filePath);
  return { byteSize: info.size, width, height };
}

/**
 * The link-preview derivative for a product share page. WhatsApp and other
 * crawlers do not run JavaScript, so this file is generated once and stored in
 * R2. Keep it as a JPEG under 300 KB, as required by AGENTS.md.
 */
async function generateOgImage({ label, accent, filePath }) {
  await sharp(Buffer.from(placeholderSvg({ label, width: 1200, height: 630, accent })))
    .jpeg({ quality: 82, mozjpeg: true })
    .toFile(filePath);

  const info = await stat(filePath);
  if (info.size > 300 * 1024) {
    throw new Error(`Open Graph image is too large (${info.size} bytes): ${filePath}`);
  }

  return { byteSize: info.size, width: 1200, height: 630 };
}

async function runWrangler(args) {
  const { stdout, stderr } = await execFileAsync('npx', ['wrangler', ...args], {
    cwd: ROOT,
    env: { ...process.env, WRANGLER_HIDE_BANNER: 'true' },
    maxBuffer: 20 * 1024 * 1024,
  });
  if (stdout.trim()) process.stdout.write(stdout);
  if (stderr.trim()) process.stderr.write(stderr);
}

async function assertSchemaReady() {
  const args = [
    'd1',
    'execute',
    'DB',
    '--env',
    ENVIRONMENT,
    '--command',
    'SELECT 1 FROM categories LIMIT 1',
    '--yes',
  ];
  args.push(REMOTE ? '--remote' : '--local');

  try {
    await execFileAsync('npx', ['wrangler', ...args], {
      cwd: ROOT,
      env: { ...process.env, WRANGLER_HIDE_BANNER: 'true' },
    });
  } catch {
    const command = REMOTE ? 'npm run db:migrate:demo' : 'npm run db:migrate:local';
    throw new Error(
      `The ${ENVIRONMENT} database has no schema yet. Run \`${command}\` first, then seed again.`,
    );
  }
}

function deleteSampleMediaSql() {
  return `DELETE FROM media
WHERE (owner_type = 'project' AND owner_id IN (SELECT id FROM projects WHERE is_sample = 1))
   OR (owner_type = 'product' AND owner_id IN (SELECT id FROM products WHERE is_sample = 1));`;
}

function buildSql(sampleMedia) {
  const statements = [];

  if (RESET) {
    // Reset clears all demo content, including any rows the owner may have made
    // while testing. Settings are kept; only content is restored to samples.
    statements.push('DELETE FROM media;');
    statements.push('DELETE FROM products;');
    statements.push('DELETE FROM projects;');
    statements.push('DELETE FROM categories;');
  } else {
    statements.push(deleteSampleMediaSql());
    statements.push('DELETE FROM products WHERE is_sample = 1;');
    statements.push('DELETE FROM projects WHERE is_sample = 1;');
    statements.push('DELETE FROM categories WHERE is_sample = 1;');
  }

  for (const category of categories) {
    statements.push(
      `INSERT INTO categories (slug, name, description, position, is_sample, created_at, updated_at)
VALUES (${sql(category.slug)}, ${sql(category.name)}, ${sql(category.description)}, ${category.position}, 1, ${sql(PAST)}, ${sql(PAST)});`,
    );
  }

  for (const project of projects) {
    statements.push(
      `INSERT INTO projects (slug, title, description, location, progress_status, publish_state, publish_at, is_sample, created_at, updated_at)
VALUES (${sql(project.slug)}, ${sql(project.title)}, ${sql(project.description)}, ${sql(project.location)}, ${sql(project.progress_status)}, ${sql(project.publish_state)}, ${sql(project.publish_at)}, 1, ${sql(PAST)}, ${sql(PAST)});`,
    );

    const image = sampleMedia.get(project.slug);
    statements.push(
      `INSERT INTO media (owner_type, owner_id, kind, r2_key, external_url, alt, position, width, height, byte_size, content_type, created_at)
VALUES ('project', (SELECT id FROM projects WHERE slug = ${sql(project.slug)}), 'image', ${sql(image.r2Key)}, NULL, ${sql(`Sample image: ${project.title} (demo placeholder).`)}, 0, ${image.width}, ${image.height}, ${image.byteSize}, 'image/webp', ${sql(PAST)});`,
    );
  }

  for (const product of products) {
    const image = sampleMedia.get(product.slug);

    statements.push(
      `INSERT INTO products (slug, name, description, category_id, price_kes, old_price_kes, og_r2_key, publish_state, publish_at, is_sample, created_at, updated_at)
VALUES (${sql(product.slug)}, ${sql(product.name)}, ${sql(product.description)}, (SELECT id FROM categories WHERE slug = ${sql(product.categorySlug)}), ${product.price_kes}, ${sql(product.old_price_kes)}, ${sql(image.ogR2Key)}, ${sql(product.publish_state)}, ${sql(product.publish_at)}, 1, ${sql(PAST)}, ${sql(PAST)});`,
    );

    statements.push(
      `INSERT INTO media (owner_type, owner_id, kind, r2_key, external_url, alt, position, width, height, byte_size, content_type, created_at)
VALUES ('product', (SELECT id FROM products WHERE slug = ${sql(product.slug)}), 'image', ${sql(image.r2Key)}, NULL, ${sql(`Sample image: ${product.name} (demo placeholder).`)}, 0, ${image.width}, ${image.height}, ${image.byteSize}, 'image/webp', ${sql(PAST)});`,
    );
  }

  statements.push(
    `INSERT INTO settings (key, value, updated_at)
VALUES ('demo.seed_version', '1', ${sql(new Date().toISOString())})
ON CONFLICT (key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at;`,
  );
  statements.push(
    `INSERT INTO settings (key, value, updated_at)
VALUES ('demo.seeded_at', ${sql(new Date().toISOString())}, ${sql(new Date().toISOString())})
ON CONFLICT (key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at;`,
  );

  return `${statements.join('\n\n')}\n`;
}

async function main() {
  await assertSchemaReady();

  await mkdir(IMAGE_DIR, { recursive: true });
  await mkdir(path.join(IMAGE_DIR, 'projects'), { recursive: true });
  await mkdir(path.join(IMAGE_DIR, 'products'), { recursive: true });

  const sampleMedia = new Map();
  const uploads = [];

  console.warn('Generating sample images...');
  for (const [index, project] of projects.entries()) {
    const r2Key = `demo/sample/projects/${project.slug}.webp`;
    const filePath = path.join(IMAGE_DIR, 'projects', `${project.slug}.webp`);
    const info = await generateImage({
      label: project.title,
      width: project.imageWidth,
      height: project.imageHeight,
      accent: index % 2 === 0 ? PALETTE.primary : PALETTE.secondary,
      filePath,
    });
    sampleMedia.set(project.slug, { ...info, r2Key, filePath });
    uploads.push({ r2Key, filePath, contentType: 'image/webp' });
  }

  for (const [index, product] of products.entries()) {
    const accent = index % 2 === 0 ? PALETTE.secondary : PALETTE.primary;

    const r2Key = `demo/sample/products/${product.slug}.webp`;
    const filePath = path.join(IMAGE_DIR, 'products', `${product.slug}.webp`);
    const info = await generateImage({
      label: product.name,
      width: 1000,
      height: 1000,
      accent,
      filePath,
    });

    const ogR2Key = `demo/sample/products/${product.slug}-og.jpg`;
    const ogFilePath = path.join(IMAGE_DIR, 'products', `${product.slug}-og.jpg`);
    const og = await generateOgImage({ label: product.name, accent, filePath: ogFilePath });

    sampleMedia.set(product.slug, {
      ...info,
      r2Key,
      filePath,
      ogR2Key,
      ogFilePath,
      ogByteSize: og.byteSize,
    });
    uploads.push(
      { r2Key, filePath, contentType: 'image/webp' },
      { r2Key: ogR2Key, filePath: ogFilePath, contentType: 'image/jpeg' },
    );
  }

  console.warn(`Uploading ${uploads.length} sample images to ${REMOTE ? 'remote' : 'local'} R2 bucket "${DEMO_BUCKET}"...`);
  for (const upload of uploads) {
    const args = [
      'r2',
      'object',
      'put',
      `${DEMO_BUCKET}/${upload.r2Key}`,
      '--file',
      upload.filePath,
      '--content-type',
      upload.contentType,
      '--cache-control',
      'public, max-age=31536000, immutable',
      '--env',
      ENVIRONMENT,
    ];
    args.push(REMOTE ? '--remote' : '--local');
    await runWrangler(args);
  }

  const sqlText = buildSql(sampleMedia);
  await writeFile(SQL_FILE, sqlText, 'utf8');
  console.warn(`Applying ${RESET ? 'reset + seed' : 'sample seed'} to ${REMOTE ? 'remote' : 'local'} D1 (${ENVIRONMENT})...`);

  const d1Args = [
    'd1',
    'execute',
    'DB',
    '--env',
    ENVIRONMENT,
    '--file',
    SQL_FILE,
    '--yes',
  ];
  d1Args.push(REMOTE ? '--remote' : '--local');
  await runWrangler(d1Args);

  const visibleProjects = projects.filter(
    (project) =>
      project.publish_state === 'published' ||
      (project.publish_state === 'scheduled' && Date.parse(project.publish_at) <= NOW),
  ).length;
  const visibleProducts = products.filter(
    (product) =>
      product.publish_state === 'published' ||
      (product.publish_state === 'scheduled' && Date.parse(product.publish_at) <= NOW),
  ).length;

  console.log('');
  console.log(`Seeded ${categories.length} categories, ${projects.length} projects and ${products.length} products.`);
  console.log(`Public now: ${visibleProjects} projects and ${visibleProducts} products (drafts and future schedules stay hidden).`);
  console.log(`Sample image: /media/${uploads[0].r2Key}`);
  if (!REMOTE) console.log('Start the site with `npm run dev`, then open that path on http://localhost:4321.');
}

main().catch((error) => {
  console.error('');
  console.error('Demo seed failed:', error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
