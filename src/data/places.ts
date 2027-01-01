/*
 * Where fights take place. A level has a theme, and each of its fights has its own place. Stefan
 * picks the themes and places; levels without any yet use the basketball court.
 */

export type PlaceId = 'court' | 'bathroom' | 'hallway' | 'bus_stop' | 'classroom';

export interface LevelTheme {
  name: string;
  /** One for each fight of the level. */
  places: readonly PlaceId[];
}

const LEVEL_THEMES: Readonly<Partial<Record<number, LevelTheme>>> = {
  1: { name: 'Schoolyard', places: ['court', 'bathroom', 'hallway', 'bus_stop', 'classroom'] },
};

export function themeOf(level: number): LevelTheme | null {
  return LEVEL_THEMES[level] ?? null;
}

export function placeOf(level: number, fight: number): PlaceId {
  return themeOf(level)?.places[fight - 1] ?? 'court';
}

export type PropKind = 'bench' | 'crate' | 'bin' | 'desk';

interface PropKindSpec {
  width: number;
  height: number;
  /** Blocks the way. The others can be walked past, but everything can be stood on. */
  isSolid: boolean;
  /** Damage it takes to break, or null for what never breaks. */
  hp: number | null;
}

export const PROP_KINDS: Readonly<Record<PropKind, PropKindSpec>> = {
  bench: { width: 170, height: 58, isSolid: false, hp: null },
  crate: { width: 74, height: 74, isSolid: true, hp: 30 },
  bin: { width: 58, height: 72, isSolid: true, hp: 24 },
  /** Breaks under a strike, or under a fighter who is knocked or thrown into it. */
  desk: { width: 96, height: 54, isSolid: false, hp: 14 },
};

/** A thing to jump on or break, by the middle of its base. */
export interface PropSpec {
  kind: PropKind;
  x: number;
  /** Leaves an item behind when it breaks. */
  hasItem?: boolean;
}

export const PLACE_PROPS: Readonly<Record<PlaceId, readonly PropSpec[]>> = {
  court: [
    { kind: 'bench', x: -460 },
    { kind: 'crate', x: 460, hasItem: true },
  ],
  bathroom: [{ kind: 'bin', x: 400, hasItem: true }],
  hallway: [
    { kind: 'bench', x: -660 },
    { kind: 'bin', x: 560, hasItem: true },
  ],
  bus_stop: [
    { kind: 'bench', x: -650 },
    { kind: 'bin', x: 560, hasItem: true },
  ],
  classroom: [
    { kind: 'desk', x: -600 },
    { kind: 'desk', x: -380, hasItem: true },
    { kind: 'desk', x: 0 },
    { kind: 'desk', x: 380, hasItem: true },
    { kind: 'desk', x: 600 },
  ],
};
