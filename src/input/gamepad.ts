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

function readLeftStick(pad: PadSource): StickPosition {
  if (pad.mapping === 'standard') {
    const x = Number(isDown(pad, D_PAD.right)) - Number(isDown(pad, D_PAD.left));
    const y = Number(isDown(pad, D_PAD.down)) - Number(isDown(pad, D_PAD.up));
    if (x !== 0 || y !== 0) {
      const length = Math.hypot(x, y);
      return { x: x / length, y: y / length };
    }
  }
  return cleanStick(pad.axes[0] ?? 0, pad.axes[1] ?? 0);
}

function readRightStick(pad: PadSource): StickPosition {
  // Unrecognized controllers with six or more axes report the right stick on Z and Rz
  const isSpread = pad.mapping !== 'standard' && pad.axes.length >= 6;
  return cleanStick(pad.axes[2] ?? 0, pad.axes[isSpread ? 5 : 3] ?? 0);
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
      this.buttonNames =
        other.mapping !== 'standard'
          ? NUMBER_NAMES
          : isPlayStation(other.id)
            ? PLAYSTATION_NAMES
            : XBOX_NAMES;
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

    const map = pad.mapping === 'standard' ? STANDARD_BUTTONS : GENERIC_BUTTONS;
    const held = new Set<PadButton>();
    for (const [button, index] of Object.entries(map) as [PadButton, number][]) {
      if (isDown(pad, index)) {
        held.add(button);
      }
    }
    const pressed = new Set(isNew ? [] : [...held].filter((button) => !this.held.has(button)));
    this.held = held;
    return { left: readLeftStick(pad), right: readRightStick(pad), held, pressed };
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
