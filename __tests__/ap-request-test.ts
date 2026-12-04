jest.mock('expo/fetch', () => ({ fetch: jest.fn() }));
jest.mock('masto', () => ({
  MastoHttpError: class extends Error {
    statusCode: number;
    constructor({ statusCode, message }: { statusCode: number; message: string }) {
      super(message);
      this.statusCode = statusCode;
    }
  },
}));
jest.mock('@/i18n', () => ({ t: (key: string, options: object) => `${key} ${JSON.stringify(options)}` }));

import { fetch } from 'expo/fetch';

import { requestJson } from '@/api/ap/request';

const reply = (status: number, body: unknown) =>
  jest.mocked(fetch).mockResolvedValue({ ok: status < 400, status, json: async () => body } as unknown as Awaited<ReturnType<typeof fetch>>);

describe('requestJson', () => {
  it('sends the token and a JSON body', async () => {
    reply(200, { done: true });
    expect(await requestJson('https://g.test/api/v1/x', { method: 'PATCH', token: 't', body: { a: 1 } })).toEqual({ done: true });
    expect(jest.mocked(fetch).mock.calls[0][1]).toEqual({
      method: 'PATCH',
      headers: { Authorization: 'Bearer t', 'Content-Type': 'application/json' },
      body: '{"a":1}',
    });
  });

  it('reads no body from a reply that only accepts the request', async () => {
    for (const status of [202, 204]) {
      jest.mocked(fetch).mockResolvedValue({ ok: true, status, json: async () => Promise.reject(new Error('empty')) } as never);
      await expect(requestJson('https://g.test/x', { method: 'POST' })).resolves.toBeUndefined();
    }
  });

  it('fails with the server’s message, or the status when it gives none', async () => {
    reply(422, { error: 'Bad rule' });
    await expect(requestJson('https://g.test/x')).rejects.toMatchObject({ statusCode: 422, message: 'Bad rule' });
    jest.mocked(fetch).mockResolvedValue({ ok: false, status: 502, json: async () => Promise.reject(new Error('html')) } as never);
    await expect(requestJson('https://g.test/x')).rejects.toMatchObject({ statusCode: 502, message: 'common.requestFailed {"status":502}' });
  });
});
