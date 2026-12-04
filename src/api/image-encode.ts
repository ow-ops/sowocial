import { ImageManipulator, type ImageRef, type SaveFormat } from 'expo-image-manipulator';

import { t } from '@/i18n';

import { fileSize } from './local-file';

const MIN_WIDTH = 400;
const QUALITIES = [0.9, 0.75, 0.6, 0.45];

// Lowers the quality, then the size, until the file fits.
export async function fitImage(source: ImageRef, format: SaveFormat, maxBytes: number) {
  for (;;) {
    for (const compress of QUALITIES) {
      const result = await source.saveAsync({ compress, format });
      if ((await fileSize(result.uri)) <= maxBytes) return result;
    }
    if (source.width <= MIN_WIDTH) throw new Error(t('compose.upload.tooLarge'));
    source = await ImageManipulator.manipulate(source).resize({ width: Math.round(source.width * 0.75) }).renderAsync();
  }
}

const ascii = (bytes: Uint8Array, at: number, length: number) => String.fromCharCode(...bytes.subarray(at, at + length));

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const WEBP_ANIMATED = 0x02;

// The format of a still image that can be re-encoded; null for animations and anything else.
export function stillFormat(bytes: Uint8Array): 'jpeg' | 'png' | 'webp' | null {
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'jpeg';
  if (PNG_SIGNATURE.every((byte, i) => bytes[i] === byte)) {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    // An animated PNG declares itself in an acTL chunk before the image data.
    for (let at = 8; at + 8 <= bytes.length; at += 12 + view.getUint32(at)) {
      const type = ascii(bytes, at + 4, 4);
      if (type === 'acTL') return null;
      if (type === 'IDAT') return 'png';
    }
    return null;
  }
  if (ascii(bytes, 0, 4) === 'RIFF' && ascii(bytes, 8, 4) === 'WEBP') {
    return ascii(bytes, 12, 4) === 'VP8X' && bytes[20] & WEBP_ANIMATED ? null : 'webp';
  }
  return null;
}
