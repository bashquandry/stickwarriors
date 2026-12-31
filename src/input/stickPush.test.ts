import { describe, expect, it } from 'vitest';
import { StickPushReader } from './stickPush';

const FRAME_MS = 1000 / 60;

/** Moves a stick through these distances, one per screen frame, and returns where each push landed. */
function pushes(path: readonly (number | readonly [distance: number, deg: number])[], isHeld = false): number[] {
  const reader = new StickPushReader();
  return path.flatMap((point, i) => {
    const [distance, deg] = typeof point === 'number' ? [point, 0] : point;
    const angle = (deg * Math.PI) / 180;
    const { at, isNew } = reader.update(
      { x: Math.cos(angle) * distance, y: Math.sin(angle) * distance },
      i * FRAME_MS,
      isHeld,
    );
    return at && isNew ? [Math.round((Math.atan2(at.y, at.x) * 180) / Math.PI)] : [];
  });
}

describe('StickPushReader', () => {
  it('counts a full push once, however long it lasts', () => {
    expect(pushes([0.3, 0.7, 1, 1, 1, 1, 0.5, 0])).toEqual([0]);
  });

  it('counts a light push that stops or turns back, and ignores a nudge', () => {
    expect(pushes([0.3, 0.6, 0.62, 0.62, 0.62, 0.3, 0])).toEqual([0]);
    expect(pushes([0.3, 0.65, 0.3, 0])).toEqual([0]);
    expect(pushes([0.2, 0.4, 0.4, 0.4, 0.4, 0])).toEqual([]);
  });

  it('takes the angle from the end of a push, not the way out', () => {
    expect(pushes([[0.3, 30], [0.6, 20], [1, 0], [1, 0], 0])).toEqual([0]);
    expect(pushes([[0.3, 30], [0.55, 20], [0.7, 5], [0.7, 5], [0.7, 5], 0])).toEqual([5]);
  });

  it('counts fast repeats that never reach the middle', () => {
    expect(pushes([0.6, 1, 0.65, 1, 0.65, 1, 0.65, 1])).toHaveLength(4);
  });

  it('does not repeat when a held stick wobbles', () => {
    expect(pushes([1, 0.95, 0.88, 1, 0.9, 1, 0.85, 1])).toHaveLength(1);
  });

  it('counts a snap straight across the middle', () => {
    expect(pushes([1, 1, [1, 180], [1, 180]])).toEqual([0, 180]);
  });

  it('keeps a held push, such as a block, while the stick eases off', () => {
    expect(pushes([1, 0.8, 0.5, 0.9, 1], true)).toHaveLength(1);
  });
});
