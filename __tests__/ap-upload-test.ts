jest.mock('masto', () => ({ MastoHttpError: class extends Error {} }));
jest.mock('expo/fetch', () => ({ fetch: jest.fn() }));
jest.mock('@/utils/kv', () => ({ readItem: () => null, writeItem: () => undefined }));
jest.mock('@/api/local-file', () => ({
  formFile: async (uri: string) => uri,
  fileBytes: jest.fn(),
  fileSize: async (uri: string) => (uri.startsWith('out.') ? 1_000 : 9_000),
}));
jest.mock('expo-image-manipulator', () => ({
  SaveFormat: { JPEG: 'jpeg', PNG: 'png', WEBP: 'webp' },
  ImageManipulator: { manipulate: jest.fn() },
}));

import { fetch } from 'expo/fetch';
import { ImageManipulator } from 'expo-image-manipulator';
import type { mastodon } from 'masto';

import { uploadMedia } from '@/api/ap/upload';
import { fileBytes } from '@/api/local-file';
import { setPref } from '@/prefs/store';

// Picked files of 5000 bytes.
const file = (...header: number[]) => Object.assign(new Uint8Array(5_000), header);
const JPEG = file(0xff, 0xd8, 0xff, 0xe0);
const PNG = file(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0, 0x49, 0x44, 0x41, 0x54);
const GIF = file(0x47, 0x49, 0x46, 0x38, 0x39, 0x61);

const save = async ({ format }: { format: string }) => ({ uri: `out.${format}` });
const saveAsync = jest.fn(save);
const image = { width: 4000, height: 3000, saveAsync };
const resize = jest.fn(() => ({ renderAsync: async () => ({ ...image, width: 3325, height: 2494 }) }));
jest.mocked(ImageManipulator.manipulate).mockImplementation(() => ({ renderAsync: async () => image, resize }) as never);

const masto = (supportedMimeTypes: string[]) =>
  ({
    v2: { instance: { fetch: async () => ({ configuration: { mediaAttachments: { supportedMimeTypes, imageMatrixLimit: 16_777_216, imageSizeLimit: 10_000_000 } } }) } },
  }) as unknown as mastodon.rest.Client;

let sent: FormData | undefined;
jest.mocked(fetch).mockImplementation((async (_url: string, init: { body: FormData }) => {
  sent = init.body;
  return { ok: true, json: async () => ({ id: '1', url: 'https://m.test/1' }) };
}) as never);

const upload = async (bytes: Uint8Array<ArrayBuffer>, types = ['image/jpeg', 'image/webp']) => {
  jest.mocked(fileBytes).mockResolvedValue(bytes);
  await uploadMedia(masto(types), { instance: 'https://m.test', token: 't' }, { uri: 'picked', description: 'Alt', focus: { x: 0.5, y: 0 } }, new AbortController().signal);
  return sent!;
};

beforeEach(() => {
  setPref('compressImages', true);
  saveAsync.mockReset().mockImplementation(save);
  resize.mockClear();
});

describe('uploadMedia with compression', () => {
  it('sends the original while the setting is off', async () => {
    setPref('compressImages', false);
    expect((await upload(JPEG)).get('file')).toBe('picked');
    expect(saveAsync).not.toHaveBeenCalled();
  });

  it('sends a WebP copy, scaled down to 3840x2160 worth of pixels, with the same description and focus', async () => {
    const form = await upload(JPEG);
    expect(form.get('file')).toBe('out.webp');
    expect(ImageManipulator.manipulate).toHaveBeenCalledWith('picked', { maxWidth: 3840, maxHeight: 3840 });
    expect(resize).toHaveBeenCalledWith({ width: 3325 });
    expect([form.get('description'), form.get('focus')]).toEqual(['Alt', '0.50,0.00']);
  });

  it('falls back to JPEG for a JPEG when WebP cannot be saved or the server does not take it', async () => {
    saveAsync.mockRejectedValueOnce(new Error('no webp'));
    expect((await upload(JPEG)).get('file')).toBe('out.jpeg');
    expect((await upload(JPEG, ['image/jpeg'])).get('file')).toBe('out.jpeg');
  });

  it('never turns a PNG into a JPEG, and leaves it undecoded when there is nothing else to save it as', async () => {
    jest.mocked(ImageManipulator.manipulate).mockClear();
    expect((await upload(PNG, ['image/jpeg'])).get('file')).toBe('picked');
    expect(ImageManipulator.manipulate).not.toHaveBeenCalled();
  });

  it('tries JPEG when the WebP copy is no smaller', async () => {
    saveAsync.mockImplementationOnce(async () => ({ uri: 'bigger' }));
    expect((await upload(JPEG)).get('file')).toBe('out.jpeg');
  });

  it('sends a GIF untouched', async () => {
    expect((await upload(GIF)).get('file')).toBe('picked');
    expect(saveAsync).not.toHaveBeenCalled();
  });

  it('sends the original when the copy fails or is no smaller', async () => {
    saveAsync.mockRejectedValue(new Error('broken'));
    expect((await upload(JPEG)).get('file')).toBe('picked');
    saveAsync.mockImplementation(async () => ({ uri: 'bigger' }));
    expect((await upload(JPEG)).get('file')).toBe('picked');
  });

  it('sends the original when the image cannot be read', async () => {
    jest.mocked(ImageManipulator.manipulate).mockImplementationOnce(() => ({ renderAsync: async () => Promise.reject(new Error('unreadable')) }) as never);
    expect((await upload(JPEG)).get('file')).toBe('picked');
  });
});
