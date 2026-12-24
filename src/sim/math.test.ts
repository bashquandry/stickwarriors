import { expect, it } from 'vitest';
import { expDecay, sin } from './math';

it('matches Math.sin and Math.exp closely enough for movement', () => {
  for (let x = -50; x <= 50; x += 0.37) {
    expect(sin(x)).toBeCloseTo(Math.sin(x), 6);
  }
  expect(sin(1000)).toBeCloseTo(Math.sin(1000), 6);
  for (let x = 0; x <= 1; x += 0.1) {
    expect(expDecay(x)).toBeCloseTo(Math.exp(-x), 3);
  }
});
