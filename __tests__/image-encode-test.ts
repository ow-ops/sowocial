jest.mock('expo-image-manipulator', () => ({ ImageManipulator: {} }));

import { stillFormat } from '@/api/image-encode';

const ascii = (text: string) => [...text].map((c) => c.charCodeAt(0));
const u32 = (n: number) => [n >>> 24, (n >>> 16) & 0xff, (n >>> 8) & 0xff, n & 0xff];
const chunk = (type: string, length = 0) => [...u32(length), ...ascii(type), ...new Array<number>(length + 4).fill(0)];
const png = (...chunks: number[][]) => new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, ...chunks.flat()]);
const webp = (kind: string, flags = 0) => new Uint8Array([...ascii('RIFF'), 0, 0, 0, 0, ...ascii('WEBP'), ...ascii(kind), 0, 0, 0, 0, flags]);

describe('stillFormat', () => {
  it('re-encodes JPEG, still PNG and still WebP', () => {
    expect(stillFormat(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))).toBe('jpeg');
    expect(stillFormat(png(chunk('IHDR', 13), chunk('IDAT', 2)))).toBe('png');
    expect(stillFormat(webp('VP8 '))).toBe('webp');
    expect(stillFormat(webp('VP8X', 0x10))).toBe('webp');
  });

  it('leaves animations alone', () => {
    expect(stillFormat(png(chunk('IHDR', 13), chunk('acTL', 8), chunk('IDAT', 2)))).toBeNull();
    expect(stillFormat(webp('VP8X', 0x12))).toBeNull();
    expect(stillFormat(new Uint8Array(ascii('GIF89a')))).toBeNull();
  });

  it('leaves formats it does not know alone', () => {
    expect(stillFormat(new Uint8Array([0, 0, 0, 0x18, ...ascii('ftypheic')]))).toBeNull();
    expect(stillFormat(new Uint8Array())).toBeNull();
  });
});
