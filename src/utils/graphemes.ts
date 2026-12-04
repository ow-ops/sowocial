import { countGraphemes } from 'unicode-segmenter/grapheme';

export const graphemesLeft = (value: string, max: number) => max - countGraphemes(value.trim());

export const nearLimit = (left: number, max: number) => left <= max / 5;

// Bluesky counts graphemes; Mastodon counts characters, as code points.
export const lengthLeft = (graphemeLimit: boolean, value: string, max: number) =>
  graphemeLimit ? graphemesLeft(value, max) : max - [...value.trim()].length;
