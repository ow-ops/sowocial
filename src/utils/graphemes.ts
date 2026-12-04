import { countGraphemes } from 'unicode-segmenter/grapheme';

export const graphemesLeft = (value: string, max: number) => max - countGraphemes(value.trim());

// The counter appears once a fifth of the limit remains.
export const nearLimit = (left: number, max: number) => left <= max / 5;

// Mastodon counts characters, as code points.
export const charactersLeft = (value: string, max: number) => max - [...value.trim()].length;
