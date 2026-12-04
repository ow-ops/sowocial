import type { mastodon } from 'masto';

import { hiddenFromHome, homeParams } from '@/api/ap/home-filters';

const all = { homeBoosts: true, homeReplies: true, homeQuotes: true, homeDirect: true };
const status = (fields: Partial<mastodon.v1.Status>) =>
  ({ reblog: null, inReplyToId: null, quote: null, visibility: 'public', ...fields }) as mastodon.v1.Status;

describe('home filters', () => {
  it('sends only the filters that are on', () => {
    expect(homeParams(all)).toEqual({});
    expect(JSON.parse(JSON.stringify(homeParams({ ...all, homeBoosts: false, homeDirect: false })))).toEqual({
      excludeReblogs: true,
      excludeDirect: true,
    });
  });

  it('hides streamed posts the server would leave out', () => {
    const reply = status({ inReplyToId: '1' });
    expect(hiddenFromHome(reply, all)).toBe(false);
    expect(hiddenFromHome(reply, { ...all, homeReplies: false })).toBe(true);
    expect(hiddenFromHome(status({ reblog: reply }), { ...all, homeReplies: false })).toBe(false);
    expect(hiddenFromHome(status({ reblog: reply }), { ...all, homeBoosts: false })).toBe(true);
    expect(hiddenFromHome(status({ quote: {} as mastodon.v1.Status['quote'] }), { ...all, homeQuotes: false })).toBe(true);
    expect(hiddenFromHome(status({ visibility: 'direct' }), { ...all, homeDirect: false })).toBe(true);
  });
});
