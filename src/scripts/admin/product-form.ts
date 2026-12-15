/** Admin catalog (product) form + media handlers. */

const ADMIN_HEADER = 'x-wooden-nayls-admin';

type ApiResult = { ok: true; [k: string]: unknown } | { ok: false; message?: string };

function byId<T extends HTMLElement>(id: string): T | null {
  return document.getElementById(id) as T | null;
}
function show(el: HTMLElement | null, visible: boolean) { if (el) el.hidden = !visible; }
function setText(el: HTMLElement | null, text: string) { if (el) el.textContent = text; }

async function apiJson(url: string, method: string, body: unknown): Promise<ApiResult> {
  const res = await fetch(url, {
    method,
    headers: { 'content-type': 'application/json', [ADMIN_HEADER]: '1' },
    body: JSON.stringify(body),
    credentials: 'same-origin',
  });
  return (await res.json().catch(() => ({ ok: false, message: 'Something went wrong. Please try again.' }))) as ApiResult;
}

async function apiForm(url: string, form: FormData): Promise<ApiResult> {
  const res = await fetch(url, { method: 'POST', headers: { [ADMIN_HEADER]: '1' }, body: form, credentials: 'same-origin' });
  return (await res.json().catch(() => ({ ok: false, message: 'Something went wrong. Please try again.' }))) as ApiResult;
}

function readForm(form: HTMLFormElement) {
  const data = new FormData(form);
  return {
    name: String(data.get('name') ?? ''),
    description: String(data.get('description') ?? ''),
    categoryId: String(data.get('categoryId') ?? ''),
    priceKes: String(data.get('priceKes') ?? ''),
    oldPriceKes: String(data.get('oldPriceKes') ?? ''),
    publishAt: String(data.get('publishAt') ?? ''),
  };
}

function setBusy(buttons: HTMLButtonElement[], busy: boolean) { for (const b of buttons) b.disabled = busy; }
function formError(message: string) {
  const box = byId<HTMLElement>('form-error');
  setText(byId<HTMLElement>('form-error-text'), message);
  show(box, true);
  box?.scrollIntoView({ block: 'nearest' });
}
function clearFormError() { show(byId<HTMLElement>('form-error'), false); }
function formSuccess(message: string) {
  setText(byId<HTMLElement>('form-success-text'), message);
  show(byId<HTMLElement>('form-success'), true);
}

async function submitProduct(url: string, method: 'POST' | 'PUT', form: HTMLFormElement, intent: string) {
  clearFormError();
  show(byId<HTMLElement>('form-success'), false);
  const status = byId<HTMLElement>('form-status');
  const buttons = Array.from(form.querySelectorAll<HTMLButtonElement>('button[data-intent]'));
  setBusy(buttons, true);
  setText(status, 'Saving...');

  const raw = readForm(form);
  const payload = {
    ...raw,
    categoryId: raw.categoryId === '' ? null : Number(raw.categoryId),
    priceKes: raw.priceKes === '' ? '' : Number(raw.priceKes),
    oldPriceKes: raw.oldPriceKes === '' ? null : Number(raw.oldPriceKes),
    intent,
  };
  const result = await apiJson(url, method, payload);
  setBusy(buttons, false);
  if (!result.ok) {
    setText(status, '');
    formError(result.message ?? 'Could not save. Please check the details and try again.');
    return null;
  }
  setText(status, 'Saved.');
  return result;
}

export function initCategoryForm() {
  const form = byId<HTMLFormElement>('category-form');
  const status = byId<HTMLElement>('category-status');
  if (!form || !status) return;
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const name = String(new FormData(form).get('name') ?? '').trim();
    if (!name) { setText(status, 'Please enter a category name.'); return; }
    setText(status, 'Saving category...');
    const result = await apiJson('/api/admin/categories', 'POST', { name });
    if (!result.ok) { setText(status, result.message ?? 'Could not save the category.'); return; }
    window.location.href = '/admin/catalog/?cat=1';
  });
}

export function initProductCreateForm() {
  const form = byId<HTMLFormElement>('product-form');
  if (!form) return;
  form.addEventListener('click', (e) => {
    const btn = (e.target as HTMLElement).closest<HTMLButtonElement>('button[data-intent]');
    if (btn) form.dataset.intent = btn.dataset.intent || '';
  });
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const intent = form.dataset.intent || 'draft';
    const result = await submitProduct('/api/admin/products', 'POST', form, intent);
    if (result && typeof result.id === 'number') {
      window.location.href = `/admin/catalog/${result.id}/?created=1`;
    }
  });
}

export function initProductEditPage() {
  const form = byId<HTMLFormElement>('product-form');
  if (!form) return;
  const productId = form.dataset.productId;
  if (!productId) return;

  document.querySelectorAll<HTMLElement>('[data-nairobi-time]').forEach((el) => {
    const iso = el.dataset.nairobiTime;
    if (!iso) return;
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return;
    el.textContent = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Africa/Nairobi', day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false,
    }).format(d);
  });

  form.addEventListener('click', (e) => {
    const btn = (e.target as HTMLElement).closest<HTMLButtonElement>('button[data-intent]');
    if (btn) form.dataset.intent = btn.dataset.intent || '';
  });
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const intent = form.dataset.intent || 'publish';
    const result = await submitProduct(`/api/admin/products/${productId}`, 'PUT', form, intent);
    if (result) {
      formSuccess('Changes saved.');
      setText(byId<HTMLElement>('form-status'), '');
      window.setTimeout(() => window.location.reload(), 500);
    }
  });

  initPhotoUpload(productId);
  initMediaActions();
  initDeleteProduct(productId);
}

async function loadImageFromFile(file: File): Promise<HTMLImageElement> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.decoding = 'async';
    img.src = url;
    await img.decode();
    return img;
  } finally {
    URL.revokeObjectURL(url);
  }
}

async function resizeToWebp(file: File, maxSize: number, quality: number): Promise<{ blob: Blob; width: number; height: number }> {
  const img = await loadImageFromFile(file);
  const srcW = img.naturalWidth || img.width;
  const srcH = img.naturalHeight || img.height;
  const scale = Math.min(1, maxSize / Math.max(srcW, srcH));
  const width = Math.max(1, Math.round(srcW * scale));
  const height = Math.max(1, Math.round(srcH * scale));
  const canvas = document.createElement('canvas');
  canvas.width = width; canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Could not prepare the photo on this device.');
  ctx.drawImage(img, 0, 0, width, height);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/webp', quality));
  if (!blob) throw new Error('Could not prepare the photo on this device.');
  return { blob, width, height };
}

async function resizeToJpegCover(file: File, targetW: number, targetH: number, quality: number): Promise<Blob> {
  // Center-crop to exact aspect (1200x630) for OG/share image.
  const img = await loadImageFromFile(file);
  const srcW = img.naturalWidth || img.width;
  const srcH = img.naturalHeight || img.height;
  const scale = Math.max(targetW / srcW, targetH / srcH);
  const drawW = srcW * scale;
  const drawH = srcH * scale;
  const dx = (targetW - drawW) / 2;
  const dy = (targetH - drawH) / 2;
  const canvas = document.createElement('canvas');
  canvas.width = targetW; canvas.height = targetH;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Could not prepare the share image on this device.');
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, targetW, targetH);
  ctx.drawImage(img, dx, dy, drawW, drawH);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality));
  if (!blob) throw new Error('Could not prepare the share image on this device.');
  return blob;
}

function initPhotoUpload(productId: string) {
  const form = byId<HTMLFormElement>('photo-upload-form');
  const fileInput = byId<HTMLInputElement>('photo-file');
  const altInput = byId<HTMLInputElement>('photo-alt');
  const status = byId<HTMLElement>('photo-upload-status');
  const preview = byId<HTMLImageElement>('photo-preview');
  const previewWrap = byId<HTMLElement>('photo-preview-wrap');
  const btn = byId<HTMLButtonElement>('photo-upload-btn');
  if (!form || !fileInput || !altInput || !status || !btn) return;

  fileInput.addEventListener('change', () => {
    const file = fileInput.files?.[0];
    if (!file || !preview || !previewWrap) return;
    preview.src = URL.createObjectURL(file);
    show(previewWrap, true);
  });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const file = fileInput.files?.[0];
    const alt = altInput.value.trim();
    if (!file) { setText(status, 'Please choose a photo first.'); return; }
    if (!alt) { setText(status, 'Please add a short description for the photo.'); altInput.focus(); return; }
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) { setText(status, 'Please choose a JPG, PNG or WebP photo.'); return; }

    btn.disabled = true;
    setText(status, 'Preparing the photo on your device...');
    try {
      const main = await resizeToWebp(file, 1600, 0.82);
      const thumb = await resizeToWebp(file, 600, 0.78);
      const og = await resizeToJpegCover(file, 1200, 630, 0.84);
      setText(status, 'Uploading photo...');
      const fd = new FormData();
      fd.set('alt', alt);
      fd.set('width', String(main.width));
      fd.set('height', String(main.height));
      fd.set('file', new File([main.blob], 'photo.webp', { type: 'image/webp' }));
      fd.set('thumb', new File([thumb.blob], 'thumb.webp', { type: 'image/webp' }));
      fd.set('og', new File([og], 'og.jpg', { type: 'image/jpeg' }));
      const result = await apiForm(`/api/admin/products/${productId}/images`, fd);
      if (!result.ok) {
        setText(status, result.message ?? 'The photo could not be uploaded. Please try again.');
        btn.disabled = false;
        return;
      }
      setText(status, 'Photo uploaded. Refreshing...');
      window.location.reload();
    } catch (err) {
      setText(status, err instanceof Error ? err.message : 'The photo could not be prepared. Please try a different photo.');
      btn.disabled = false;
    }
  });
}

function initMediaActions() {
  document.addEventListener('click', async (e) => {
    const target = e.target as HTMLElement;
    const saveAlt = target.closest<HTMLButtonElement>('[data-save-alt]');
    if (saveAlt) {
      const id = saveAlt.dataset.saveAlt;
      const row = saveAlt.closest('[data-media-id]');
      const input = row?.querySelector<HTMLInputElement>('[data-alt-input]');
      const status = row?.querySelector<HTMLElement>(`[data-media-status="${id}"]`);
      const alt = input?.value.trim() ?? '';
      if (!alt) { setText(status ?? null, 'Please add a short description.'); return; }
      saveAlt.disabled = true;
      setText(status ?? null, 'Saving...');
      const result = await apiJson(`/api/admin/media/${id}`, 'PATCH', { alt });
      saveAlt.disabled = false;
      setText(status ?? null, result.ok ? 'Saved.' : (result.message ?? 'Could not save.'));
      return;
    }
    const makeCover = target.closest<HTMLButtonElement>('[data-make-cover]');
    if (makeCover) {
      const id = makeCover.dataset.makeCover;
      const row = makeCover.closest('[data-media-id]');
      const status = row?.querySelector<HTMLElement>(`[data-media-status="${id}"]`);
      if (!window.confirm('Make this the main product photo?')) return;
      makeCover.disabled = true;
      setText(status ?? null, 'Updating...');
      const result = await apiJson(`/api/admin/media/${id}`, 'PATCH', { action: 'make-cover' });
      if (!result.ok) { setText(status ?? null, result.message ?? 'Could not update.'); makeCover.disabled = false; return; }
      window.location.reload();
      return;
    }
    const del = target.closest<HTMLButtonElement>('[data-delete-media]');
    if (del) {
      const id = del.dataset.deleteMedia;
      const kind = del.dataset.mediaKind ?? 'item';
      const row = del.closest('[data-media-id]');
      const status = row?.querySelector<HTMLElement>(`[data-media-status="${id}"]`);
      if (!window.confirm(`Remove this ${kind}? This cannot be undone.`)) return;
      del.disabled = true;
      setText(status ?? null, 'Removing...');
      const result = await apiJson(`/api/admin/media/${id}`, 'DELETE', {});
      if (!result.ok) { setText(status ?? null, result.message ?? 'Could not remove.'); del.disabled = false; return; }
      window.location.reload();
    }
  });
}

function initDeleteProduct(productId: string) {
  const btn = byId<HTMLButtonElement>('delete-product-btn');
  const status = byId<HTMLElement>('delete-product-status');
  if (!btn) return;
  btn.addEventListener('click', async () => {
    const name = byId<HTMLInputElement>('name')?.value?.trim() || 'this product';
    const ok = window.confirm(`Delete the draft "${name}"?\n\nThis cannot be undone.`);
    if (!ok) return;
    btn.disabled = true;
    setText(status, 'Deleting...');
    const result = await apiJson(`/api/admin/products/${productId}`, 'DELETE', {});
    if (!result.ok) { setText(status, result.message ?? 'Could not delete this product.'); btn.disabled = false; return; }
    window.location.href = '/admin/catalog/?deleted=1';
  });
}
