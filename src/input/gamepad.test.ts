import { describe, expect, it } from 'vitest';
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
    const generic = { mapping: '' as const, id: 'USB Joystick', axes: [0, 0, -1, 0, 0, 0] };
    show(pad({ ...generic, down: [0] }));
    show(pad(generic));
    const frame = show(pad({ ...generic, down: [1] }));
    expect(frame?.right).toEqual({ x: -1, y: 0 });
    expect(frame?.pressed.has('south')).toBe(true);
    expect(reader.buttonNames?.south).toBe('2');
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
