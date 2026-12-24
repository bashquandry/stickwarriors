export function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function moveToward(current: number, target: number, maxDelta: number): number {
  if (Math.abs(target - current) <= maxDelta) {
    return target;
  }
  return current + Math.sign(target - current) * maxDelta;
}

const TAU = Math.PI * 2;

/**
 * Sine from plain arithmetic. Browsers may round Math.sin and Math.exp differently, which would
 * slowly pull two devices running the same fight apart, so fight rules use these instead.
 */
export function sin(x: number): number {
  let a = x - TAU * Math.round(x / TAU);
  if (a > Math.PI / 2) {
    a = Math.PI - a;
  } else if (a < -Math.PI / 2) {
    a = -Math.PI - a;
  }
  const s = a * a;
  return a * (1 - (s / 6) * (1 - (s / 20) * (1 - (s / 42) * (1 - (s / 72) * (1 - s / 110)))));
}

/** Math.exp(-x) for small x >= 0, from plain arithmetic. See sin(). */
export function expDecay(x: number): number {
  return 1 / (1 + x * (1 + (x / 2) * (1 + (x / 3) * (1 + (x / 4) * (1 + (x / 5) * (1 + x / 6))))));
}
