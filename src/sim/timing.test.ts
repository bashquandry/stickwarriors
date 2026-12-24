import { describe, expect, it } from 'vitest';
import { FixedStepper, STEP_SEC } from './FixedStepper';
import { InputLatch } from './input';
import { press } from './testHelpers';

function stepsPerSecond(refreshRate: number): number {
  const stepper = new FixedStepper();
  let steps = 0;
  for (let frame = 0; frame < refreshRate; frame++) {
    steps += stepper.advance(1 / refreshRate);
  }
  return steps;
}

describe('FixedStepper', () => {
  it.each([30, 60, 90, 120, 144])('runs 60 steps a second on a %i Hz screen', (refreshRate) => {
    expect(stepsPerSecond(refreshRate)).toBe(60);
  });

  it('runs exactly one step per frame on a slightly uneven 60 Hz screen', () => {
    const stepper = new FixedStepper();
    for (const jitter of [0.0004, -0.0003, 0.0007, -0.0007, 0]) {
      expect(stepper.advance(STEP_SEC + jitter)).toBe(1);
      expect(stepper.blend).toBe(1);
    }
  });

  it('draws between steps on a faster screen', () => {
    const stepper = new FixedStepper();
    expect(stepper.advance(1 / 120)).toBe(1);
    expect(stepper.blend).toBeCloseTo(0.5);
    expect(stepper.advance(1 / 120)).toBe(0);
    expect(stepper.blend).toBeCloseTo(1);
  });

  it('slows down after a stall instead of skipping ahead', () => {
    expect(new FixedStepper().advance(5)).toBe(3);
  });

  it('catches up on postponed steps, up to a limit', () => {
    const stepper = new FixedStepper();
    stepper.postpone(2);
    expect(stepper.advance(STEP_SEC)).toBe(3);
    expect(stepper.advance(STEP_SEC)).toBe(1);
    stepper.postpone(100);
    expect(stepper.advance(0)).toBe(6);
  });

  it('gives up a step when it keeps having to wait', () => {
    const stepper = new FixedStepper();
    const due = Array.from({ length: 30 }, () => {
      stepper.postpone(1);
      return stepper.advance(0);
    });
    expect(due.reduce((a, b) => a + b)).toBe(29);
  });
});

describe('InputLatch', () => {
  it('gives a press to one step only, and keeps held controls held', () => {
    const latch = new InputLatch();
    latch.push(press({ moveX: 1, punchJustPressed: true, grappleTaps: 1 }));
    expect(latch.take()).toMatchObject({ moveX: 1, punchJustPressed: true, grappleTaps: 1 });
    expect(latch.take()).toMatchObject({ moveX: 1, punchJustPressed: false, grappleTaps: 0 });
  });

  it('keeps a press, with its direction, through frames that run no step', () => {
    const latch = new InputLatch();
    latch.push(press({ aimY: -1, punchJustPressed: true, grappleTaps: 1 }));
    latch.push(press({ aimY: 0, blockHeld: true }));
    latch.push(press({ aimY: 0, blockHeld: true }));
    expect(latch.take()).toMatchObject({
      aimY: -1,
      punchJustPressed: true,
      blockHeld: true,
      grappleTaps: 1,
    });
  });

  it('adds up grapple taps from several frames', () => {
    const latch = new InputLatch();
    latch.push(press({ grappleTaps: 1 }));
    latch.push(press({ grappleTaps: 2 }));
    expect(latch.take().grappleTaps).toBe(3);
  });
});
