import { GAMEPAD } from './stickConfig';

/** A button by where it sits, since every maker prints a different name on it. */
export type PadButton =
  | 'south'
  | 'east'
  | 'west'
  | 'north'
  | 'l1'
  | 'r1'
  | 'l2'
  | 'r2'
  | 'start'
  | 'l3'
  | 'r3';

export interface StickPosition {
  x: number;
  y: number;
}

export interface PadFrame {
  /** From -1 to 1 each way, with down positive. Exactly zero when the stick rests. */
  left: StickPosition;
  right: StickPosition;
  held: ReadonlySet<PadButton>;
  /** Buttons that went down since the last frame. */
  pressed: ReadonlySet<PadButton>;
}

/** The parts of the browser's Gamepad that are read here. */
export type PadSource = Pick<Gamepad, 'id' | 'index' | 'connected' | 'mapping' | 'axes'> & {
  readonly buttons: ReadonlyArray<Pick<GamepadButton, 'value'>>;
};

type ButtonMap = Readonly<Record<PadButton, number>>;
export type ButtonNames = Readonly<Record<PadButton, string>>;

const STANDARD_BUTTONS: ButtonMap = {
  south: 0,
  east: 1,
  west: 2,
  north: 3,
  l1: 4,
  r1: 5,
  l2: 6,
  r2: 7,
  start: 9,
  l3: 10,
  r3: 11,
};

/** The usual order on USB controllers that the browser doesn't recognize. */
const GENERIC_BUTTONS: ButtonMap = { ...STANDARD_BUTTONS, west: 0, south: 1, east: 2 };

const STICK_NAMES = { l3: 'Left stick click', r3: 'Right stick click' } as const;

/**
 * The order 8BitDo controllers use outside their Xbox mode, shared by others with 15 or more
 * buttons. It leaves gaps at 2, 5 and 12. The letters are printed in different places on different
 * models, so this goes by letter: south is A, east is B, west is X and north is Y.
 */
const LETTER_BUTTONS: ButtonMap = {
  south: 0,
  east: 1,
  west: 3,
  north: 4,
  l1: 6,
  r1: 7,
  l2: 8,
  r2: 9,
  start: 11,
  l3: 13,
  r3: 14,
};

export const XBOX_NAMES: ButtonNames = {
  south: 'A',
  east: 'B',
  west: 'X',
  north: 'Y',
  l1: 'LB',
  r1: 'RB',
  l2: 'LT',
  r2: 'RT',
  start: 'Menu',
  ...STICK_NAMES,
};

const PLAYSTATION_NAMES: ButtonNames = {
  south: '✕',
  east: '○',
  west: '□',
  north: '△',
  l1: 'L1',
  r1: 'R1',
  l2: 'L2',
  r2: 'R2',
  start: 'Options',
  ...STICK_NAMES,
};

const LETTER_NAMES: ButtonNames = {
  ...PLAYSTATION_NAMES,
  south: 'A',
  east: 'B',
  west: 'X',
  north: 'Y',
  start: 'Start',
};

/** Generic controllers have numbers printed on them, counted from 1. */
const NUMBER_NAMES = {
  ...Object.fromEntries(
    Object.entries(GENERIC_BUTTONS).map(([button, index]) => [button, String(index + 1)]),
  ),
  ...STICK_NAMES,
} as ButtonNames;

const D_PAD = { up: 12, down: 13, left: 14, right: 15 } as const;

const isPlayStation = (id: string): boolean => /054c|playstation|dualshock|dualsense/i.test(id);

/** Ignores the small drift of a resting stick, and lets a worn stick still reach the rim. */
export function cleanStick(x: number, y: number): StickPosition {
  const distance = Math.hypot(x, y);
  if (distance < GAMEPAD.deadzone) {
    return { x: 0, y: 0 };
  }
  const push = Math.min(1, (distance - GAMEPAD.deadzone) / (GAMEPAD.rim - GAMEPAD.deadzone));
  return { x: (x / distance) * push, y: (y / distance) * push };
}

function isDown(pad: PadSource, index: number): boolean {
  return (pad.buttons[index]?.value ?? 0) > GAMEPAD.pressedAt;
}

/** Which buttons a controller has where, and what is printed on them. */
function describe(pad: PadSource): { map: ButtonMap; names: ButtonNames } {
  if (pad.mapping === 'standard') {
    return { map: STANDARD_BUTTONS, names: isPlayStation(pad.id) ? PLAYSTATION_NAMES : XBOX_NAMES };
  }
  if (/2dc8|8bitdo/i.test(pad.id) || pad.buttons.length >= 15) {
    return { map: LETTER_BUTTONS, names: LETTER_NAMES };
  }
  return { map: GENERIC_BUTTONS, names: NUMBER_NAMES };
}

/** The D-pad of an unrecognized controller is one axis: eighths of a turn clockwise from up. */
const HAT_AXIS = 9;

function readDPad(pad: PadSource): StickPosition | null {
  if (pad.mapping !== 'standard') {
    const eighths = ((pad.axes[HAT_AXIS] ?? 0) + 1) * 3.5;
    const isPressed = eighths > -0.1 && eighths < 7.1 && Math.abs(eighths - Math.round(eighths)) < 0.1;
    const angle = (Math.round(eighths) * Math.PI) / 4;
    return isPressed ? { x: Math.sin(angle), y: -Math.cos(angle) } : null;
  }
  const x = Number(isDown(pad, D_PAD.right)) - Number(isDown(pad, D_PAD.left));
  const y = Number(isDown(pad, D_PAD.down)) - Number(isDown(pad, D_PAD.up));
  const length = Math.hypot(x, y);
  return length > 0 ? { x: x / length, y: y / length } : null;
}

/**
 * Finds the right stick. Unrecognized controllers put it on one of three pairs of axes, and may
 * have triggers on the others. A trigger rests at one end, and a stick in the middle.
 */
class RightStickFinder {
  private static readonly PAIRS = [
    [2, 5],
    [3, 4],
    [2, 3],
  ] as const;

  private readonly pairs: ReadonlyArray<readonly [number, number]>;
  private readonly hasMoved = new Set<number>();

  /** @param pad The controller when it was first used, with its sticks most likely at rest. */
  public constructor(pad: PadSource) {
    const isStick = (axis: number): boolean => Math.abs(pad.axes[axis] ?? 1) < 0.5;
    const possible = RightStickFinder.PAIRS.filter(([x, y]) => isStick(x) && isStick(y));
    this.pairs = pad.mapping === 'standard' || possible.length === 0 ? [[2, 3]] : possible;
  }

  public read(pad: PadSource): StickPosition {
    for (const axis of [2, 3, 4, 5]) {
      if (Math.abs(pad.axes[axis] ?? 0) > 0.5) {
        this.hasMoved.add(axis);
      }
    }
    // Axes a controller doesn't have never move, so the pair that moved most is the stick
    const moved = ([x, y]: readonly [number, number]): number =>
      Number(this.hasMoved.has(x)) + Number(this.hasMoved.has(y));
    const [x, y] = this.pairs.reduce((best, pair) => (moved(pair) > moved(best) ? pair : best));
    return cleanStick(pad.axes[x] ?? 0, pad.axes[y] ?? 0);
  }
}

/**
 * Reads the controller in use. One reader is shared by every scene, so a button held while the
 * scene changes isn't taken for a new press.
 */
export class GamepadReader {
  private readonly readPads: () => ReadonlyArray<PadSource | null>;
  private index: number | null = null;
  private held: ReadonlySet<PadButton> = new Set();
  private notice: string | null = null;
  private map: ButtonMap = STANDARD_BUTTONS;
  private rightStick: RightStickFinder | null = null;

  /** The names printed on the buttons of the controller in use, or null without one. */
  public buttonNames: ButtonNames | null = null;

  public constructor(readPads: () => ReadonlyArray<PadSource | null>) {
    this.readPads = readPads;
  }

  /** Returns what the controller is doing now, or null when none is in use. */
  public read(): PadFrame | null {
    const pads = this.readPads().filter((pad): pad is PadSource => pad?.connected === true);
    let pad = pads.find(({ index }) => index === this.index);

    // A button press picks the controller, as some other devices also show up as one.
    // That press only wakes it, and does nothing in the game.
    const other = pads.find(
      (candidate) =>
        candidate !== pad &&
        candidate.axes.length >= 2 &&
        candidate.buttons.some((_, i) => isDown(candidate, i)),
    );
    const isNew = other !== undefined && (pad === undefined || this.held.size === 0);
    if (isNew) {
      pad = other;
      this.index = other.index;
      const { map, names } = describe(other);
      this.map = map;
      this.buttonNames = names;
      this.rightStick = new RightStickFinder(other);
      this.notice = 'Controller ready';
    }

    if (!pad) {
      if (this.index !== null) {
        this.notice = 'Controller unplugged';
      }
      this.index = null;
      this.buttonNames = null;
      this.held = new Set();
      return null;
    }

    const held = new Set<PadButton>();
    for (const [button, index] of Object.entries(this.map) as [PadButton, number][]) {
      if (isDown(pad, index)) {
        held.add(button);
      }
    }
    const pressed = new Set(isNew ? [] : [...held].filter((button) => !this.held.has(button)));
    this.held = held;
    return {
      left: readDPad(pad) ?? cleanStick(pad.axes[0] ?? 0, pad.axes[1] ?? 0),
      right: this.rightStick?.read(pad) ?? { x: 0, y: 0 },
      held,
      pressed,
    };
  }

  /** Returns news for the player once, such as a controller being unplugged. */
  public takeNotice(): string | null {
    const { notice } = this;
    this.notice = null;
    return notice;
  }
}

/** Shared by the whole page. Browsers without controller support report none. */
export const gamepadReader = new GamepadReader(() => navigator.getGamepads?.() ?? []);
