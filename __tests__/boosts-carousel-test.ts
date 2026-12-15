import type { Post } from '@/model/post';
import { groupBoosts } from '@/utils/boosts-carousel';

// 'p' is a post, 'b' a boost, 'g' a boost by a group account, 'j' a post joined to the one above it.
const page = (shape: string, prefix = ''): Post[] =>
  [...shape].map(
    (c, i) =>
      ({
        key: `${prefix}${i}`,
        repostedBy: c === 'b' || c === 'g' ? { protocol: 'ap', raw: { ap: { group: c === 'g' } } } : undefined,
        joined: c === 'j' ? { above: true } : undefined,
      }) as unknown as Post,
  );

const summary = (pages: Post[][]) => {
  const { hidden, at } = groupBoosts(pages);
  return {
    hidden: [...hidden],
    at: [...at].map(([key, c]) => ({ key, boosts: c.boosts.map((b) => b.key), after: c.after })),
  };
};

it('leaves short pages alone', () => {
  expect(summary([page('bbbbbbbbbb')])).toEqual({ hidden: [], at: [] });
});

it('leaves a page with few scattered boosts alone', () => {
  expect(summary([page('pbppbpppbppp')])).toEqual({ hidden: [], at: [] });
});

it('groups three boosts in a row halfway down the page', () => {
  expect(summary([page('pbbbpppppppp')])).toEqual({
    hidden: ['1', '2', '3'],
    at: [{ key: '7', boosts: ['1', '2', '3'], after: false }],
  });
});

it('groups boosts that are over a quarter of the page', () => {
  expect(summary([page('pbpbpbppbppp')]).hidden).toEqual(['1', '3', '5', '8']);
});

it('puts the carousel at the end when boosts are most of the page', () => {
  expect(summary([page('bbbbbbbbbbpb')]).at).toEqual([
    { key: '11', boosts: ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9', '11'], after: true },
  ]);
});

it('keeps boosts by group accounts in the timeline', () => {
  expect(summary([page('pgggpppppppp')])).toEqual({ hidden: [], at: [] });
});

it('does not split a thread', () => {
  expect(summary([page('bbbppppjjjpp')]).at[0].key).toBe('10');
});

it('groups each page on its own', () => {
  const result = summary([page('pbbbpppppppp', 'a'), page('pppppppppppp', 'b')]);
  expect(result.at.map((c) => c.key)).toEqual(['a7']);
});
