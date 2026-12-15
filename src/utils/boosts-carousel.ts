import type { Post } from '@/model/post';
import type { TimelinePost } from '@/utils/timeline';

type Carousel = { boosts: Post[]; after: boolean };

export type BoostCarousels = {
  // Boosts shown in a carousel instead of their own row.
  hidden: Set<string>;
  // Keyed by the row the carousel shows on: above its post, or below it when `after`.
  at: Map<string, Carousel>;
};

export const NO_CAROUSELS: BoostCarousels = { hidden: new Set(), at: new Map() };

// Group accounts boost every post sent to them, so those stay in the timeline.
const carouselable = (p: Post) =>
  !!p.repostedBy && !p.gap && !(p.repostedBy.protocol === 'ap' && p.repostedBy.raw?.ap.group);

// Phanpy's rule, per page: more than 10 posts where boosts are over a quarter, or 3 come in a row,
// get their boosts in one carousel halfway down the page, or at its end when boosts are most of it.
function groupPage(page: TimelinePost[], out: BoostCarousels) {
  if (page.length <= 10) return;
  const boosts: Post[] = [];
  const rest: TimelinePost[] = [];
  let run = 0;
  let longest = 0;
  for (const p of page) {
    if (carouselable(p)) {
      boosts.push(p);
      longest = Math.max(longest, ++run);
    } else {
      rest.push(p);
      run = 0;
    }
  }
  if (boosts.length <= page.length / 4 && longest < 3) return;

  for (const b of boosts) out.hidden.add(b.key);
  // Never between two posts of a thread.
  const host = boosts.length > (page.length * 3) / 4 ? undefined : rest.slice(Math.floor(rest.length / 2)).find((p) => !p.joined?.above);
  if (host) out.at.set(host.key, { boosts, after: false });
  else out.at.set(page[page.length - 1].key, { boosts, after: true });
}

export function groupBoosts(pages: Post[][]): BoostCarousels {
  const out: BoostCarousels = { hidden: new Set(), at: new Map() };
  for (const page of pages) groupPage(page, out);
  return out;
}
