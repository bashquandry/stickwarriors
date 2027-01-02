/*
 * Where fights take place. Each fight of a zone has its own place. Stefan picks the zones and
 * places. To add a zone, give it an id and an entry in ZONES; it is then open to everyone.
 */

export type ZoneId = 'schoolyard' | 'streets' | 'underground';

export type PlaceId =
  | 'court'
  | 'bathroom'
  | 'hallway'
  | 'bus_stop'
  | 'classroom'
  | 'sidewalk'
  | 'empty_lot'
  | 'tunnel'
  | 'construction'
  | 'coffee_shop'
  | 'warehouse'
  | 'junkyard'
  | 'ring'
  | 'car_meet'
  | 'rooftop';

export interface Zone {
  id: ZoneId;
  name: string;
  /** What to expect there, for the page where a zone is picked. */
  about: string;
  /** One for each fight. */
  places: readonly PlaceId[];
}

/** In the order they are listed. They can be fought in any order. */
export const ZONES: readonly Zone[] = [
  {
    id: 'schoolyard',
    name: 'Schoolyard',
    about: 'Court, bathroom, hallway, bus stop, classroom',
    places: ['court', 'bathroom', 'hallway', 'bus_stop', 'classroom'],
  },
  {
    id: 'streets',
    name: 'The Streets',
    about: 'Sidewalk, empty lot, tunnel, construction site, coffee shop',
    places: ['sidewalk', 'empty_lot', 'tunnel', 'construction', 'coffee_shop'],
  },
  {
    id: 'underground',
    name: 'Underground',
    about: 'Warehouse, junkyard, fight ring, car meet, rooftop',
    places: ['warehouse', 'junkyard', 'ring', 'car_meet', 'rooftop'],
  },
];

export function zoneOf(id: ZoneId): Zone {
  return ZONES.find((zone) => zone.id === id)!;
}

export function placeOf(zone: ZoneId, fight: number): PlaceId {
  return zoneOf(zone).places[fight - 1];
}

export type PropKind = 'bench' | 'crate' | 'bin' | 'desk' | 'table' | 'barrel' | 'tires' | 'bricks' | 'ac_unit' | 'car' | 'sports_car';

/** One level part of the top of something, measured across from its middle. */
export interface PropTop {
  from: number;
  to: number;
  height: number;
}

interface PropKindSpec {
  width: number;
  height: number;
  /** Blocks the way. The others can be walked past, but everything can be stood on. */
  isSolid: boolean;
  /** Damage it takes to break, or null for what never breaks. */
  hp: number | null;
  /** Cars only: their parts, each at its own height. Each dents by itself when someone is slammed on it. */
  tops?: readonly PropTop[];
}

/** A part of a car can't be dented any further than this. */
export const MAX_DENTS = 4;

export const PROP_KINDS: Readonly<Record<PropKind, PropKindSpec>> = {
  bench: { width: 170, height: 58, isSolid: false, hp: null },
  crate: { width: 74, height: 74, isSolid: true, hp: 30 },
  bin: { width: 58, height: 72, isSolid: true, hp: 24 },
  /** Breaks under a strike, or under a fighter who is knocked or thrown into it. */
  desk: { width: 96, height: 54, isSolid: false, hp: 14 },
  table: { width: 84, height: 56, isSolid: false, hp: 14 },
  barrel: { width: 52, height: 72, isSolid: true, hp: 30 },
  tires: { width: 88, height: 50, isSolid: false, hp: null },
  bricks: { width: 150, height: 56, isSolid: false, hp: null },
  ac_unit: { width: 132, height: 60, isSolid: false, hp: null },
  car: {
    width: 310,
    height: 94,
    isSolid: false,
    hp: null,
    tops: [
      { from: -155, to: -102, height: 64 },
      { from: -102, to: 62, height: 94 },
      { from: 62, to: 155, height: 58 },
    ],
  },
  sports_car: {
    width: 310,
    height: 80,
    isSolid: false,
    hp: null,
    tops: [
      { from: -155, to: -88, height: 54 },
      { from: -88, to: 34, height: 80 },
      { from: 34, to: 155, height: 50 },
    ],
  },
};

export type CarLook = 'blue' | 'taxi' | 'junk' | 'flames' | 'bolt';

/** A thing to jump on or break, by the middle of its base. */
export interface PropSpec {
  kind: PropKind;
  x: number;
  /** Leaves an item behind when it breaks. */
  hasItem?: boolean;
  /** Cars only, and the last two only on sports cars. A junk car starts out dented. */
  look?: CarLook;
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
  sidewalk: [
    { kind: 'car', x: -400, look: 'blue' },
    { kind: 'car', x: 390, look: 'taxi' },
    { kind: 'bin', x: 680, hasItem: true },
  ],
  empty_lot: [
    { kind: 'car', x: -470, look: 'junk' },
    { kind: 'tires', x: 330 },
    { kind: 'barrel', x: 600, hasItem: true },
  ],
  tunnel: [
    { kind: 'tires', x: -480 },
    { kind: 'crate', x: 420, hasItem: true },
    { kind: 'bin', x: 700 },
  ],
  construction: [
    { kind: 'bricks', x: -420 },
    { kind: 'barrel', x: 390, hasItem: true },
    { kind: 'bricks', x: 640 },
  ],
  coffee_shop: [
    { kind: 'table', x: -620, hasItem: true },
    { kind: 'table', x: -360 },
    { kind: 'table', x: 340 },
    { kind: 'table', x: 620, hasItem: true },
  ],
  warehouse: [
    { kind: 'crate', x: -440 },
    { kind: 'barrel', x: 380 },
    { kind: 'crate', x: 660, hasItem: true },
  ],
  junkyard: [
    { kind: 'car', x: -400, look: 'junk' },
    { kind: 'tires', x: 290 },
    { kind: 'barrel', x: 610, hasItem: true },
  ],
  // Kept clear, like any ring
  ring: [],
  car_meet: [
    { kind: 'sports_car', x: -420, look: 'flames' },
    { kind: 'sports_car', x: 390, look: 'bolt' },
    { kind: 'bin', x: 720, hasItem: true },
  ],
  rooftop: [
    { kind: 'ac_unit', x: -430 },
    { kind: 'crate', x: 420, hasItem: true },
    { kind: 'ac_unit', x: 660 },
  ],
};
