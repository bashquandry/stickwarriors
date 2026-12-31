import { describe, expect, it } from 'vitest';
import { HOLD_STICK_ZONES, findStickZone } from './stickConfig';
import { GamepadReader, cleanStick, type PadSource } from './gamepad';

function pad(patch: Partial<PadSource> & { down?: number[] } = {}): PadSource {
  const { down = [], ...rest } = patch;
  return {
    id: 'Xbox 360 Controller',
    index: 0,
    connected: true,
    mapping: 'standard',
    axes: [0, 0, 0, 0],
    buttons: Array.from({ length: 17 }, (_, i) => ({ value: down.includes(i) ? 1 : 0 })),
    ...rest,
  };
}

/** A reader whose controllers are swapped by the test. */
function setUp(): { show: (...pads: (PadSource | null)[]) => ReturnType<GamepadReader['read']>; reader: GamepadReader } {
  let pads: (PadSource | null)[] = [];
  const reader = new GamepadReader(() => pads);
  return {
    reader,
    show: (...next) => {
      pads = next;
      return reader.read();
    },
  };
}

describe('GamepadReader', () => {
  it('waits for a button before using a controller, and does not act on that press', () => {
    const { show, reader } = setUp();
    expect(show(pad({ axes: [1, 0, 0, 0] }))).toBeNull();
    expect(show(pad({ down: [0] }))?.pressed.size).toBe(0);
    expect(reader.takeNotice()).toBe('Controller ready');
    expect(reader.takeNotice()).toBeNull();
  });

  it('reports a press once while the button stays down', () => {
    const { show } = setUp();
    show(pad({ down: [9] }));
    show(pad());
    expect(show(pad({ down: [2] }))?.pressed.has('west')).toBe(true);
    const later = show(pad({ down: [2] }));
    expect(later?.pressed.size).toBe(0);
    expect(later?.held.has('west')).toBe(true);
  });

  it('moves with the D-pad as well as the left stick', () => {
    const { show } = setUp();
    show(pad({ down: [0] }));
    expect(show(pad({ down: [14] }))?.left).toEqual({ x: -1, y: 0 });
    expect(show(pad({ axes: [0, 1, 0, 0] }))?.left).toEqual({ x: 0, y: 1 });
  });

  it('finds the sticks and buttons of a generic USB controller', () => {
    const { show, reader } = setUp();
    const showGeneric = (axes: number[], down: number[]) => {
      const { buttons, ...rest } = pad({ mapping: '', id: 'USB Joystick', axes, down });
      return show({ ...rest, buttons: buttons.slice(0, 12) });
    };
    showGeneric([0, 0, 0, 0, 0, 0], [0]);
    showGeneric([0, 0, 0, 0, 0, 0], []);
    const frame = showGeneric([0, 0, -1, 0, 0, 0], [1]);
    expect(frame?.right).toEqual({ x: -1, y: 0 });
    expect(frame?.pressed.has('south')).toBe(true);
    expect(reader.buttonNames?.south).toBe('2');
  });

  describe('an 8BitDo controller outside its Xbox mode', () => {
    const REST = [0, 0, 0, 0, 0, 0, 0, 0, 0, 1.29];
    const bitdo = { mapping: '' as const, id: '8BitDo Pro 2 (Vendor: 2dc8 Product: 6003)', axes: REST };

    it.each([
      [9, 'r2'],
      [8, 'l2'],
      [13, 'l3'],
      [14, 'r3'],
      [11, 'start'],
      [0, 'south'],
      [4, 'north'],
    ] as const)('reads button %i as %s', (index, button) => {
      const { show } = setUp();
      show(pad({ ...bitdo, down: [6] }));
      show(pad(bitdo));
      expect([...(show(pad({ ...bitdo, down: [index] }))?.pressed ?? [])]).toEqual([button]);
    });

    it('reads its D-pad', () => {
      const { show } = setUp();
      expect(show(pad({ ...bitdo, down: [0] }))?.left).toEqual({ x: 0, y: 0 });
      const left = show(pad({ ...bitdo, axes: REST.with(9, 5 / 7) }))?.left;
      expect(left?.x).toBeCloseTo(-1);
      expect(left?.y).toBeCloseTo(0);
    });

    it.each([
      ['Z and Rz', [2, 5], []],
      ['Rx and Ry, with triggers on Z and Rz', [3, 4], [2, 5]],
      ['Rx and Ry, with no triggers', [3, 4], []],
      ['the third and fourth axis, with triggers after them', [2, 3], [4, 5]],
    ] as const)('finds the right stick on %s', (_, [x, y], triggers) => {
      const { show } = setUp();
      const rest = triggers.reduce<number[]>((axes, axis) => axes.with(axis, -1), REST);
      expect(show(pad({ ...bitdo, axes: rest, down: [0] }))?.right).toEqual({ x: 0, y: 0 });
      expect(show(pad({ ...bitdo, axes: rest.with(y, -1) }))?.right).toEqual({ x: 0, y: -1 });
      expect(show(pad({ ...bitdo, axes: rest.with(x, 1) }))?.right).toEqual({ x: 1, y: 0 });
    });
  });

  it('notices when the controller is unplugged', () => {
    const { show, reader } = setUp();
    show(pad({ down: [0] }));
    reader.takeNotice();
    expect(show(null)).toBeNull();
    expect(reader.takeNotice()).toBe('Controller unplugged');
    expect(reader.buttonNames).toBeNull();
  });

  it('switches to another controller when a button is pressed on it', () => {
    const { show, reader } = setUp();
    show(pad({ down: [0] }));
    show(pad());
    const sony = { index: 1, id: 'Wireless Controller (Vendor: 054c)' };
    show(pad(), pad({ ...sony, down: [0] }));
    expect(reader.buttonNames?.south).toBe('✕');
  });
});

describe('cleanStick', () => {
  it('ignores drift and lets a worn stick reach the rim', () => {
    expect(cleanStick(0.1, -0.1)).toEqual({ x: 0, y: 0 });
    expect(cleanStick(0, 0.93).y).toBeCloseTo(1);
  });
});

describe('the right stick while holding an opponent', () => {
  const zoneAt = (deg: number): string => findStickZone(deg, null, 0, HOLD_STICK_ZONES).id;

  it('throws when pulled straight down, or down and to the left', () => {
    expect([75, 90, 105, 135, 150].map(zoneAt)).toEqual(Array(5).fill('low_punch'));
  });

  it('leaves no gap between zones', () => {
    HOLD_STICK_ZONES.forEach(({ endDeg }, i) => {
      const next = HOLD_STICK_ZONES[(i + 1) % HOLD_STICK_ZONES.length];
      expect((next.startDeg + 360) % 360).toBe((endDeg + 360) % 360);
    });
  });
});
