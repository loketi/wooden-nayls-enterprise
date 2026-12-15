/**
 * Admin project form + media handlers.
 * - Plain fetch() JSON/multipart calls with the required admin header.
 * - Images are resized in the browser before upload (max 1600px main WebP,
 *   600px thumb WebP). Videos are uploaded as MP4 (size checked server-side too).
 */

const ADMIN_HEADER = 'x-wooden-nayls-admin';

type ApiResult = { ok: true; [k: string]: unknown } | { ok: false; message?: string };

function byId<T extends HTMLElement>(id: string): T | null {
  return document.getElementById(id) as T | null;
}

function show(el: HTMLElement | null, visible: boolean) {
  if (!el) return;
  el.hidden = !visible;
}

function setText(el: HTMLElement | null, text: string) {
  if (!el) return;
  el.textContent = text;
}

async function apiJson(url: string, method: string, body: unknown): Promise<ApiResult> {
  const res = await fetch(url, {
    method,
    headers: {
      'content-type': 'application/json',
      [ADMIN_HEADER]: '1',
    },
    body: JSON.stringify(body),
    credentials: 'same-origin',
  });
  return (await res.json().catch(() => ({ ok: false, message: 'Something went wrong. Please try again.' }))) as ApiResult;
}

async function apiForm(url: string, form: FormData): Promise<ApiResult> {
  const res = await fetch(url, {
    method: 'POST',
    headers: { [ADMIN_HEADER]: '1' },
    body: form,
    credentials: 'same-origin',
  });
  return (await res.json().catch(() => ({ ok: false, message: 'Something went wrong. Please try again.' }))) as ApiResult;
}

function readProjectForm(form: HTMLFormElement) {
  const data = new FormData(form);
  return {
    title: String(data.get('title') ?? ''),
    description: String(data.get('description') ?? ''),
    location: String(data.get('location') ?? ''),
    progressStatus: String(data.get('progressStatus') ?? 'completed'),
    publishAt: String(data.get('publishAt') ?? ''),
  };
}

function setBusy(buttons: HTMLButtonElement[], busy: boolean) {
  for (const b of buttons) b.disabled = busy;
}

function formError(message: string) {
  const box = byId<HTMLElement>('form-error');
  const text = byId<HTMLElement>('form-error-text');
  setText(text, message);
  show(box, true);
  box?.scrollIntoView({ block: 'nearest' });
}

function clearFormError() {
  show(byId<HTMLElement>('form-error'), false);
}

function formSuccess(message: string) {
  const box = byId<HTMLElement>('form-success');
  const text = byId<HTMLElement>('form-success-text');
  setText(text, message);
  show(box, true);
}

async function submitProject(url: string, method: 'POST' | 'PUT', form: HTMLFormElement, intent: string) {
  clearFormError();
  show(byId<HTMLElement>('form-success'), false);
  const status = byId<HTMLElement>('form-status');
  const buttons = Array.from(form.querySelectorAll<HTMLButtonElement>('button[data-intent]'));
  setBusy(buttons, true);
  setText(status, 'Saving...');

  const payload = { ...readProjectForm(form), intent };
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

export function initProjectCreateForm() {
  const form = byId<HTMLFormElement>('project-form');
  if (!form) return;
  form.addEventListener('click', (e) => {
    const btn = (e.target as HTMLElement).closest<HTMLButtonElement>('button[data-intent]');
    if (btn) form.dataset.intent = btn.dataset.intent || '';
  });
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const intent = form.dataset.intent || 'draft';
    const result = await submitProject('/api/admin/projects', 'POST', form, intent);
    if (result && typeof result.id === 'number') {
      window.location.href = `/admin/projects/${result.id}/?created=1`;
    }
  });
}

export function initProjectEditPage() {
  const form = byId<HTMLFormElement>('project-form');
  if (!form) return;
  const projectId = form.dataset.projectId;
  if (!projectId) return;

  // format scheduled Nairobi time display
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
    const result = await submitProject(`/api/admin/projects/${projectId}`, 'PUT', form, intent);
    if (result) {
      formSuccess('Changes saved.');
      setText(byId<HTMLElement>('form-status'), '');
      // reload to reflect status badge / publish time
      window.setTimeout(() => window.location.reload(), 500);
    }
  });

  initPhotoUpload(projectId);
  initYoutubeForm(projectId);
  initVideoUpload(projectId);
  initMediaActions();
  initDeleteProject(projectId);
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
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Could not prepare the photo on this device.');
  ctx.drawImage(img, 0, 0, width, height);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/webp', quality));
  if (!blob) throw new Error('Could not prepare the photo on this device.');
  return { blob, width, height };
}

function initPhotoUpload(projectId: string) {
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
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setText(status, 'Please choose a JPG, PNG or WebP photo.'); return;
    }

    btn.disabled = true;
    setText(status, 'Preparing the photo on your device...');
    try {
      const main = await resizeToWebp(file, 1600, 0.82);
      const thumb = await resizeToWebp(file, 600, 0.78);
      setText(status, 'Uploading photo...');
      const fd = new FormData();
      fd.set('alt', alt);
      fd.set('width', String(main.width));
      fd.set('height', String(main.height));
      fd.set('file', new File([main.blob], 'photo.webp', { type: 'image/webp' }));
      fd.set('thumb', new File([thumb.blob], 'thumb.webp', { type: 'image/webp' }));
      const result = await apiForm(`/api/admin/projects/${projectId}/images`, fd);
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

function initYoutubeForm(projectId: string) {
  const form = byId<HTMLFormElement>('youtube-form');
  const status = byId<HTMLElement>('youtube-status');
  if (!form || !status) return;
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const data = new FormData(form);
    const url = String(data.get('url') ?? '').trim();
    const alt = String(data.get('alt') ?? '').trim();
    if (!url) { setText(status, 'Please paste the YouTube link.'); return; }
    if (!alt) { setText(status, 'Please add a short description for the video.'); return; }
    setText(status, 'Saving YouTube link...');
    const result = await apiJson(`/api/admin/projects/${projectId}/youtube`, 'POST', { ownerId: Number(projectId), url, alt });
    if (!result.ok) { setText(status, result.message ?? 'Could not save the YouTube link.'); return; }
    setText(status, 'YouTube video added. Refreshing...');
    window.location.reload();
  });
}

function initVideoUpload(projectId: string) {
  const form = byId<HTMLFormElement>('video-upload-form');
  const status = byId<HTMLElement>('video-upload-status');
  const btn = byId<HTMLButtonElement>('video-upload-btn');
  const fileInput = byId<HTMLInputElement>('video-file');
  const altInput = byId<HTMLInputElement>('video-alt');
  if (!form || !status || !btn || !fileInput || !altInput) return;

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const file = fileInput.files?.[0];
    const alt = altInput.value.trim();
    if (!file) { setText(status, 'Please choose an MP4 video.'); return; }
    if (!alt) { setText(status, 'Please add a short description for the video.'); return; }
    if (file.type && file.type !== 'video/mp4') { setText(status, 'Please choose an MP4 video.'); return; }
    // client-side size hint; server enforces real limit
    const maxMb = Number(byId<HTMLElement>('video-max-mb')?.textContent ?? '100');
    if (file.size > maxMb * 1024 * 1024) {
      setText(status, `This video is too large. The maximum size is ${maxMb} MB. You can use a YouTube link instead.`);
      return;
    }
    btn.disabled = true;
    setText(status, 'Uploading video. This can take a moment...');
    const fd = new FormData();
    fd.set('alt', alt);
    fd.set('file', file);
    const result = await apiForm(`/api/admin/projects/${projectId}/video`, fd);
    if (!result.ok) {
      setText(status, result.message ?? 'The video could not be uploaded.');
      btn.disabled = false;
      return;
    }
    setText(status, 'Video uploaded. Refreshing...');
    window.location.reload();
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
      if (!window.confirm('Make this the main cover photo?')) return;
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

function initDeleteProject(projectId: string) {
  const btn = byId<HTMLButtonElement>('delete-project-btn');
  const status = byId<HTMLElement>('delete-project-status');
  if (!btn) return;
  btn.addEventListener('click', async () => {
    const name = byId<HTMLInputElement>('title')?.value?.trim() || 'this project';
    const ok = window.confirm(`Delete the draft "${name}"?\n\nThis cannot be undone.`);
    if (!ok) return;
    btn.disabled = true;
    setText(status, 'Deleting...');
    const result = await apiJson(`/api/admin/projects/${projectId}`, 'DELETE', {});
    if (!result.ok) {
      setText(status, result.message ?? 'Could not delete this project.');
      btn.disabled = false;
      return;
    }
    window.location.href = '/admin/projects/?deleted=1';
  });
}
