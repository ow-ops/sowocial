import { fetch } from 'expo/fetch';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import type { mastodon } from 'masto';

import { t } from '@/i18n';
import { getPref } from '@/prefs/store';

import type { MediaDraft } from '../backend/draft';
import { fitImage, stillFormat } from '../image-encode';
import { fileBytes, fileSize, formFile } from '../local-file';
import { imageUploads, loadServer } from './server-detect';

const POLL_INTERVAL_MS = 1000;
const POLL_ATTEMPTS = 30;

const wait = (ms: number, signal: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    const timer = setTimeout(resolve, ms);
    signal.addEventListener('abort', () => {
      clearTimeout(timer);
      reject(signal.reason);
    });
  });

// Mastodon keeps no more than 3840x2160 pixels of an image, so a larger one only costs upload time.
const MAX_PIXELS = 8_294_400;
// Decoding within this edge keeps a large photo from being loaded into memory at full size.
const MAX_EDGE = 3840;

// A smaller copy of a still image, or the original when re-encoding saves nothing.
async function compressed(masto: mastodon.rest.Client, uri: string) {
  const original = await fileBytes(uri);
  const format = stillFormat(original);
  if (!format) return uri;
  const { webp, maxPixels, maxBytes } = imageUploads(await loadServer(masto));
  // Not every browser encodes WebP. JPEG has no transparency, so only a JPEG goes out as one.
  const formats = [...(webp ? [SaveFormat.WEBP] : []), ...(format === 'jpeg' ? [SaveFormat.JPEG] : [])];
  if (!formats.length) return uri;
  let source = await ImageManipulator.manipulate(uri, { maxWidth: MAX_EDGE, maxHeight: MAX_EDGE }).renderAsync();
  const scale = Math.sqrt(Math.min(MAX_PIXELS, maxPixels) / (source.width * source.height));
  if (scale < 1) source = await ImageManipulator.manipulate(source).resize({ width: Math.floor(source.width * scale) }).renderAsync();
  for (const save of formats) {
    const result = await fitImage(source, save, maxBytes).catch(() => null);
    if (result && (await fileSize(result.uri)) < original.length) return result.uri;
  }
  return uri;
}

export async function uploadMedia(
  masto: mastodon.rest.Client,
  auth: { instance: string; token: string },
  { uri, description, focus }: MediaDraft,
  signal: AbortSignal,
) {
  const form = new FormData();
  const file = getPref('compressImages') ? await compressed(masto, uri).catch(() => uri) : uri;
  form.append('file', await formFile(file));
  if (description) form.append('description', description);
  if (focus) form.append('focus', `${focus.x.toFixed(2)},${focus.y.toFixed(2)}`);

  const res = await fetch(`${auth.instance}/api/v2/media`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${auth.token}` },
    body: form,
    signal,
  });
  if (!res.ok) throw new Error(t('compose.upload.failed', { status: res.status }));
  const { id, url } = (await res.json()) as { id: string; url: string | null };

  let ready = !!url;
  for (let attempt = 0; !ready && attempt < POLL_ATTEMPTS; attempt++) {
    await wait(POLL_INTERVAL_MS, signal);
    ready = !!(await masto.v1.media.$select(id).fetch(undefined, { requestInit: { signal } })).url;
  }
  if (!ready) throw new Error(t('compose.upload.processing'));
  return id;
}
