import type { GrappleHold, InputState, RightStickSector } from '../types';

const SECTORS: readonly RightStickSector[] = [
  'uppercut',
  'hook',
  'elbow',
  'straight_punch',
  'body_shot',
  'low_punch',
  'high_kick',
  'higher_kick',
  'straight_kick',
  'lower_kick',
  'leg_kick',
  'low_sweep',
  'stomp',
];
const HOLDS: readonly GrappleHold[] = ['held', 'after_tap'];
/** The order is part of the message format, so add new ones at the end. */
const FLAGS = [
  'jumpJustPressed',
  'crouchHeld',
  'punchJustPressed',
  'kickJustPressed',
  'dodgeJustPressed',
  'specialJustPressed',
  'blockHeld',
  'fireJustPressed',
  'swapWeaponJustPressed',
  'downDiagonalJustPressed',
] as const satisfies readonly (keyof InputState)[];
const AXIS_STEPS = 100;
const MAX_TAPS = 9;

/** One step's controls as small whole numbers, which every device reads back exactly alike. */
export type PackedInput = readonly number[];

export function packInput(input: InputState): PackedInput {
  const flags = FLAGS.reduce((bits, key, i) => (input[key] ? bits | (1 << i) : bits), 0);
  return [
    flags,
    Math.round(input.moveX * AXIS_STEPS) | 0,
    Math.round(input.aimY * AXIS_STEPS) | 0,
    input.rightStickAttack ? SECTORS.indexOf(input.rightStickAttack) + 1 : 0,
    Math.min(MAX_TAPS, input.grappleTaps ?? 0),
    input.grappleHold ? HOLDS.indexOf(input.grappleHold) + 1 : 0,
    input.grappleRoll ?? 0,
  ];
}

export function unpackInput(packed: PackedInput): InputState {
  const [flags, moveX, aimY, sector, grappleTaps, hold, roll] = packed;
  const has = (key: (typeof FLAGS)[number]): boolean => (flags & (1 << FLAGS.indexOf(key))) !== 0;
  return {
    moveX: moveX / AXIS_STEPS,
    aimY: aimY / AXIS_STEPS,
    jumpJustPressed: has('jumpJustPressed'),
    crouchHeld: has('crouchHeld'),
    punchJustPressed: has('punchJustPressed'),
    kickJustPressed: has('kickJustPressed'),
    dodgeJustPressed: has('dodgeJustPressed'),
    specialJustPressed: has('specialJustPressed'),
    blockHeld: has('blockHeld'),
    fireJustPressed: has('fireJustPressed'),
    swapWeaponJustPressed: has('swapWeaponJustPressed'),
    downDiagonalJustPressed: has('downDiagonalJustPressed'),
    rightStickAttack: SECTORS[sector - 1] ?? null,
    grappleTaps,
    grappleHold: HOLDS[hold - 1] ?? null,
    grappleRoll: roll === 0 ? null : roll > 0 ? 1 : -1,
  };
}

/** Checks controls that came from another player, so a broken game can't send impossible ones. */
export function isPackedInput(value: unknown): value is PackedInput {
  const limits: readonly [min: number, max: number][] = [
    [0, (1 << FLAGS.length) - 1],
    [-AXIS_STEPS, AXIS_STEPS],
    [-AXIS_STEPS, AXIS_STEPS],
    [0, SECTORS.length],
    [0, MAX_TAPS],
    [0, HOLDS.length],
    [-1, 1],
  ];
  return (
    Array.isArray(value) &&
    value.length === limits.length &&
    limits.every(([min, max], i) => {
      const part: unknown = value[i];
      return Number.isInteger(part) && (part as number) >= min && (part as number) <= max;
    })
  );
}
