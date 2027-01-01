import {
  BEYOND,
  FLOOR_DEPTH,
  INK,
  PENCIL,
  WHITE,
  type Pen,
  type Pose,
} from './placePen';

/** Poses for a crowd, swapping between two drawings. */
export function drawCrowd(
  pen: Pen,
  crowd: readonly { x: number; up?: number; color: number; poses: readonly [Pose, Pose]; scale?: number }[],
  everyMs: number,
): void {
  pen.animate(
    [0, 1].map((i) => {
      const g = pen.makeGraphics();
      for (const { x, up = 0, color, poses, scale } of crowd) {
        pen.person(g, x, up, color, poses[i], scale);
      }
      return g;
    }),
    everyMs,
  );
}

export function drawSlabs(pen: Pen, color: number): void {
  const { left, right } = pen;
  pen.wash(left - BEYOND, -FLOOR_DEPTH, right - left + BEYOND * 2, FLOOR_DEPTH, color, 0.35);
  for (let x = left; x <= right; x += 120) {
    pen.line(x + 8, -3, x - 10, -FLOOR_DEPTH, INK, 1.5, 0.5);
  }
}

/** Runs of short lines that read as brickwork without drawing every brick. */
export function drawBricks(pen: Pen, x: number, up: number, width: number, height: number, color: number): void {
  for (let row = 0; row * 26 < height - 14; row++) {
    for (let at = (row % 3) * 31 + 12; at < width - 34; at += 96) {
      pen.line(x + at, up + 12 + row * 26, x + at + 24, up + 12 + row * 26, color, 1.2, 0.35);
    }
  }
}

export function drawChainLink(pen: Pen, from: number, to: number, height: number): void {
  for (let x = from; x < to; x += 16) {
    const end = Math.min(to, x + height);
    pen.line(x, 0, end, end - x, PENCIL, 1, 0.4);
    const start = Math.max(from, x - height);
    pen.line(x, 0, start, x - start, PENCIL, 1, 0.4);
  }
  for (let x = from; x <= to; x += 150) {
    pen.line(x, 0, x, height + 6, INK, 3.4);
  }
  pen.line(from, height, to, height, INK, 2.8);
}

/** Someone's words in a bubble, one line after another. `x` and `up` are where its tail starts. */
export function drawSpeech(pen: Pen, x: number, up: number, lines: readonly string[], everyMs: number): void {
  pen.animate(
    lines.map((words) => {
      const g = pen.makeGraphics();
      const width = words.length * 9.4 + 26;
      g.fillStyle(WHITE, 1);
      g.fillRoundedRect(x, pen.toY(up + 34), width, 34, 9);
      g.lineStyle(2.4, INK, 0.9);
      g.strokeRoundedRect(x, pen.toY(up + 34), width, 34, 9);
      g.fillTriangle(x + 12, pen.toY(up + 2), x + 28, pen.toY(up + 2), x + 4, pen.toY(up - 12));
      pen.line(x + 12, up, x + 4, up - 12, INK, 2.4, 0.9, g);
      pen.line(x + 4, up - 12, x + 28, up, INK, 2.4, 0.9, g);
      return [g, pen.text(x + width / 2, up + 17, words, 20, '#b91c1c').setDepth(g.depth + 0.1)];
    }),
    everyMs,
  );
}

export interface DogLook {
  coat: number;
  ink: number;
  words: string;
  /** Where its chain or rope is held, across from the dog and up. */
  leash: readonly (readonly [number, number])[];
}

/** Barks with its whole body, facing right. */
export function drawDog(pen: Pen, x: number, { coat, ink, words, leash }: DogLook): void {
  const frames = [0, 1].map((i) => {
    const g = pen.makeGraphics();
    const line = (x1: number, up1: number, x2: number, up2: number, width = 3.4): void =>
      pen.line(x + x1, up1, x + x2, up2, ink, width, 0.95, g);
    const lift = i * 5;
    g.fillStyle(coat, 1);
    g.fillEllipse(x + 2, pen.toY(33 + lift * 0.5), 58, 21);
    line(-26, 36, 28, 37 + lift, 4);
    line(-25, 27, 26, 27 + lift, 3);
    for (const [leg, foot] of [[-23, -27], [-17, -14], [20, 19], [26, 30]]) {
      line(leg, 29, foot, leg > 0 ? lift : 0);
    }
    // Tail up, head forward, and the jaw open on the bark
    line(-27, 37, -40, 56 + lift);
    g.fillStyle(coat, 1);
    g.fillCircle(x + 38, pen.toY(50 + lift), 12);
    line(28, 38 + lift, 32, 59 + lift);
    line(32, 60 + lift, 46, 58 + lift);
    line(46, 58 + lift, 62, 52 + lift);
    line(62, 52 + lift, 45, 47 + lift);
    line(45, 46 + lift, i ? 58 : 60, i ? 36 + lift : 46);
    line(i ? 58 : 60, i ? 36 + lift : 46, 36, 40 + lift);
    line(32, 60 + lift, 27, 70 + lift);
    line(27, 70 + lift, 39, 61 + lift);
    g.fillStyle(INK, 1);
    g.fillCircle(x + 45, pen.toY(54 + lift), 2);
    g.fillCircle(x + 62, pen.toY(52 + lift), 2.6);
    return g;
  });
  const bark = pen.text(x + 92, 84, words, 24, '#b91c1c', -8);
  pen.animate([frames[0], [frames[1], bark]], 340);
  let [fromX, fromUp] = [28, 40];
  for (const [toX, toUp] of leash) {
    pen.line(x + fromX, fromUp, x + toX, toUp, INK, 2, 0.8);
    [fromX, fromUp] = [toX, toUp];
  }
}

export function starPoints(x: number, up: number, radius: number): [number, number][] {
  return Array.from({ length: 10 }, (_, i) => {
    const angle = (i * Math.PI) / 5 + Math.PI / 2;
    const reach = i % 2 === 0 ? radius : radius * 0.45;
    return [x + Math.cos(angle) * reach, up + Math.sin(angle) * reach];
  });
}
