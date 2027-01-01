import type Phaser from 'phaser';
import {
  AMBER,
  BEYOND,
  BLUE,
  CEILING,
  FLOOR_DEPTH,
  GLASS,
  GREEN,
  INK,
  METAL,
  PENCIL,
  PURPLE,
  RED,
  WHITE,
  WOOD,
  YELLOW,
  type Pen,
  type Pose,
} from './placePen';
import { drawBricks, drawChainLink, drawCrowd, drawDog, drawSlabs, drawSpeech } from './placeParts';

const CONCRETE = 0xdcd8ce;
const DIRT = 0xd8c19c;
const BRICK = 0xd9a892;
const LAMP = 0xfff4c2;
const GOLD = 0xe0a92e;
const TAR = 0xc9c7c2;

// --- Fight 1: an empty warehouse ----------------------------------------------------------------

export function drawWarehouse(pen: Pen): void {
  const { left, right } = pen;
  pen.room(PENCIL, 0.22, 150);
  // Corrugated walls between steel columns
  for (let x = left + 15; x < right; x += 30) {
    pen.line(x, 10, x, CEILING - 4, PENCIL, 1.1, 0.25);
  }
  for (let x = left + 300; x < right; x += 300) {
    pen.box(x - 10, 0, 20, CEILING, METAL, INK, 2.2);
    pen.line(x, 2, x, CEILING - 2, INK, 1.2, 0.5);
    pen.wash(x - 9, 2, 18, 44, YELLOW, 0.9);
    for (const up of [10, 24, 38]) {
      pen.line(x - 9, up - 5, x + 9, up + 5, INK, 3.4, 0.7);
    }
  }
  // Roof trusses
  pen.line(left, CEILING - 44, right, CEILING - 44, INK, 2.6);
  for (let x = left; x < right; x += 60) {
    pen.line(x, CEILING - 44, x + 30, CEILING, INK, 1.7, 0.65);
    pen.line(x + 30, CEILING, x + 60, CEILING - 44, INK, 1.7, 0.65);
  }

  // High windows, some of them broken
  for (const [i, x] of [-830, -530, 70, 370, 670].entries()) {
    pen.box(x, 196, 160, 84, GLASS, INK, 2.6);
    for (const at of [40, 80, 120]) {
      pen.line(x + at, 196, x + at, 280, INK, 1.8);
    }
    pen.line(x, 238, x + 160, 238, INK, 1.8);
    if (i % 2 === 0) {
      pen.shape([[x + 47, 246], [x + 55, 262], [x + 50, 274], [x + 64, 268], [x + 75, 275], [x + 70, 260], [x + 76, 248], [x + 62, 253]], 0x6b7280, INK, 1.5);
    } else {
      pen.line(x + 90, 204, x + 104, 220, INK, 1.4);
      pen.line(x + 104, 220, x + 96, 234, INK, 1.4);
      pen.line(x + 104, 220, x + 117, 214, INK, 1.4);
    }
  }

  // The loading door, not quite shut
  pen.box(-232, 0, 264, 262, 0x6b7280, INK, 3);
  pen.wash(-228, 2, 256, 26, LAMP, 0.9);
  for (let up = 28; up < 252; up += 25) {
    pen.box(-230, up, 260, 25, METAL, INK, 1.5);
  }
  pen.text(-100, 156, 'DOCK 7', 46, '#6b7280', -2);
  pen.text(-100, 112, 'KEEP OUT', 26, '#b91c1c', 1);

  // What was left behind: an empty rack, a forklift, a pallet and a chain from the roof
  for (const x of [-860, -700]) {
    pen.line(x, 0, x, 170, 0xb45309, 5);
  }
  for (const up of [52, 110, 168]) {
    pen.line(-866, up, -694, up, AMBER, 5);
  }
  pen.box(-842, 55, 48, 34, WOOD, INK, 2);
  pen.box(-768, 113, 40, 30, WOOD, INK, 2);
  drawForklift(pen, 500);
  for (const up of [0, 10]) {
    pen.box(112, up, 110, 7, WOOD, INK, 1.9);
  }
  for (let up = CEILING - 44; up > 226; up -= 11) {
    pen.circle(262, up, 4.5, null, INK, 2);
  }
  pen.line(262, 220, 262, 208, INK, 3.4);
  pen.line(262, 208, 274, 202, INK, 3.4);
  pen.line(274, 202, 274, 212, INK, 3.4);
  for (const x of [-650, -350, 150, 550, 800]) {
    pen.line(x, CEILING - 44, x, 300, INK, 2);
    pen.shape([[x - 24, 282], [x - 9, 300], [x + 9, 300], [x + 24, 282]], LAMP, INK, 2.2);
  }
  pen.wash(-330, -14, 170, 6, BLUE, 0.13);
  pen.text(430, 168, 'rent overdue', 17, '#6b7280', -5);
}

function drawForklift(pen: Pen, x: number): void {
  pen.shape([[x - 52, 20], [x - 52, 62], [x - 8, 66], [x + 6, 46], [x + 38, 46], [x + 38, 20]], YELLOW, INK, 2.6);
  for (const at of [-44, 24]) {
    pen.line(x + at, 50, x + at + 6, 134, INK, 3);
  }
  pen.line(x - 44, 134, x + 36, 134, INK, 4);
  pen.line(x + 12, 46, x + 4, 74, INK, 2.6);
  pen.line(x + 47, 6, x + 47, 160, INK, 4.5);
  pen.line(x + 55, 6, x + 55, 160, INK, 3);
  pen.line(x + 55, 8, x + 104, 8, INK, 4.5);
  for (const at of [-34, 24]) {
    pen.circle(x + at, 16, 16, 0x6b7280, INK, 2.6);
    pen.circle(x + at, 16, 6, METAL, INK, 1.7);
  }
}

// --- Fight 2: a junkyard ------------------------------------------------------------------------

export function drawJunkyard(pen: Pen): void {
  const { left, right } = pen;
  pen.wash(left - BEYOND, -FLOOR_DEPTH, right - left + BEYOND * 2, FLOOR_DEPTH, DIRT, 0.65);
  // Stacks of wrecks, which carry on past both ends
  const paints = [0xd8a08c, 0xa9bfd9, 0xd6c48f, 0xa8c7ae, 0xc8b2d2, 0xcfcac0];
  const stacks: readonly (readonly [number, number])[] = [
    [-1310, 4], [-1100, 5], [-870, 5], [-650, 4], [-440, 3], [-215, 4], [480, 3], [700, 5], [920, 4], [1130, 5],
  ];
  for (const [i, [x, count]] of stacks.entries()) {
    for (let level = 0; level < count; level++) {
      const lean = ((i * 5 + level * 7) % 5) * 6 - 12;
      drawWreck(pen, x + lean, level * 52, paints[(i * 2 + level) % paints.length], (i + level) % 2 === 0);
    }
  }

  // The crane, with a car on its magnet
  pen.box(150, 0, 150, 34, 0x8b929c, INK, 2.6);
  for (let i = 0; i < 4; i++) {
    pen.circle(170 + i * 37, 17, 11, METAL, INK, 1.9);
  }
  pen.box(166, 36, 118, 62, YELLOW, INK, 2.6);
  pen.box(174, 62, 44, 62, YELLOW, INK, 2.4);
  pen.box(180, 82, 32, 34, GLASS, INK, 2);
  pen.shape([[226, 98], [246, 98], [70, 352], [56, 346]], YELLOW, INK, 2.6);
  for (let i = 0; i < 6; i++) {
    const [x, up] = [222 - i * 27, 112 + i * 39];
    pen.line(x, up, x - 4, up + 32, INK, 1.5, 0.7);
  }
  pen.line(62, 348, 62, 292, INK, 2.6);
  pen.box(20, 274, 84, 18, 0x6b7280, INK, 2.6);
  drawWreck(pen, 62, 222, 0xd8a08c, true);

  // The office, and a sign over the gate
  pen.box(330, 0, 128, 104, 0xcfdae2, INK, 2.6);
  pen.shape([[320, 104], [334, 124], [458, 124], [468, 104]], BRICK, INK, 2.4);
  pen.box(342, 44, 42, 36, GLASS, INK, 2);
  pen.box(404, 0, 38, 76, WOOD, INK, 2.2);
  pen.box(-110, 138, 150, 64, WHITE, INK, 2.8);
  pen.text(-35, 171, "SAL'S SCRAP\ncash for cars", 20, '#b91c1c', -2);
  pen.line(-96, 0, -96, 138, INK, 3.6);
  pen.line(26, 0, 26, 138, INK, 3.6);
  drawCrowd(pen, [{ x: -60, color: AMBER, poses: ['watch', 'yell'] }], 700);

  // Loose parts
  for (const [x, up, radius] of [[-320, 17, 17], [-262, 15, 15], [556, 19, 19], [826, 17, 17]] as const) {
    pen.circle(x, up, radius, 0x6b7280, INK, 2.6);
    pen.circle(x, up, radius * 0.45, WHITE, INK, 1.8);
  }
  pen.shape([[96, 0], [100, 30], [128, 36], [140, 20], [138, 0]], METAL, INK, 2.2);
  pen.line(104, 30, 98, 44, INK, 3);
  pen.line(122, 34, 126, 48, INK, 3);
  pen.line(-560, 3, -470, 8, PENCIL, 6);
  pen.shape([[750, 0], [758, 52], [800, 50], [806, 0]], GLASS, INK, 2.2);
  drawChainLink(pen, -1500, left, 190);
  drawChainLink(pen, right, 1500, 190);
}

/** A flattened car, as they are stacked. */
function drawWreck(pen: Pen, x: number, up: number, paint: number, facesRight: boolean): void {
  const way = facesRight ? 1 : -1;
  const at = (dx: number, high: number): [number, number] => [x + dx * way, up + high];
  pen.shape([at(-96, 6), at(-100, 26), at(-62, 31), at(-44, 48), at(-10, 43), at(28, 49), at(50, 30), at(94, 26), at(99, 8), at(40, 4), at(-30, 7)], paint, INK, 2.3);
  pen.shape([at(-52, 30), at(-39, 43), at(-10, 38), at(-9, 29)], 0x6b7280, INK, 1.6);
  pen.shape([at(0, 29), at(0, 38), at(25, 43), at(40, 30)], 0x6b7280, INK, 1.6);
  const line = (x1: number, up1: number, x2: number, up2: number): void => {
    const [fromX, fromUp] = at(x1, up1);
    const [toX, toUp] = at(x2, up2);
    pen.line(fromX, fromUp, toX, toUp, INK, 1.5, 0.7);
  };
  line(-92, 17, -20, 20);
  line(-20, 20, 2, 14);
  line(2, 14, 92, 18);
  for (const dx of [-62, 60]) {
    const [wheelX, wheelUp] = at(dx, 8);
    pen.circle(wheelX, wheelUp, 9, 0x4b5563, INK, 2);
  }
}

// --- Fight 3: an underground ring ---------------------------------------------------------------

/** What the people at the back get up to. */
const BACK_ROW: readonly (readonly [Pose, Pose])[] = [
  ['cash', 'cash_high'],
  ['watch', 'yell'],
  ['yell', 'yell_wide'],
  ['yell', 'watch'],
  ['film', 'film_high'],
];

export function drawRing(pen: Pen): void {
  const { left, right } = pen;
  pen.room(AMBER, 0.14, 120);
  drawBricks(pen, left, 150, right - left, 190, INK);
  // Pipes, and lamps over the ring
  pen.line(left, 322, right, 322, PENCIL, 9, 0.7);
  pen.line(left, 304, right, 304, AMBER, 5, 0.6);
  for (const x of [-540, 0, 540]) {
    pen.line(x, CEILING, x, 300, INK, 2.4);
    pen.shape([[x - 40, 276], [x - 15, 300], [x + 15, 300], [x + 40, 276]], YELLOW, INK, 2.6);
    pen.shape([[x - 38, 276], [x + 38, 276], [x + 120, 150], [x - 120, 150]], 0xfbf3d3, 0xfbf3d3, 1);
  }

  // The board with the odds
  pen.box(-262, 166, 150, 104, 0x6d7f78, INK, 2.8);
  pen.text(-187, 250, 'TONIGHT', 20, '#1f2937');
  pen.text(-187, 207, 'BLUE   3 to 1\nRED    2 to 1\nno refunds', 17, '#1f2937');
  pen.text(310, 236, 'FIRST RULE:\nDO NOT TALK', 22, '#b91c1c', -4);
  pen.text(-706, 236, 'NO COPS', 28, '#6b7280', 4);
  pen.door(810, 0x9aa5ad, 'EXIT');

  // A back row on benches, then the people at the ropes
  const inks = [0x64748b, 0x8a6d5b, 0x6b8077, 0x7b6f92];
  pen.wash(left + 2, 9, right - left - 120, 50, PENCIL, 0.2);
  drawCrowd(
    pen,
    Array.from({ length: 23 }, (_, i) => ({
      x: -850 + i * 70 + ((i * 13) % 17),
      up: 48 + ((i * 7) % 3) * 3,
      color: inks[i % inks.length],
      poses: BACK_ROW[i % BACK_ROW.length],
      scale: 0.8,
    })),
    430,
  );
  drawCrowd(
    pen,
    [
      { x: -780, color: GREEN, poses: ['cash', 'cash_high'] },
      { x: -690, color: RED, poses: ['cash_high', 'cash'] },
      { x: -300, color: PURPLE, poses: ['cash', 'cash_high'] },
      { x: -215, color: BLUE, poses: ['yell_wide', 'cash'] },
      { x: -40, color: AMBER, poses: ['cash_high', 'cash'] },
      { x: 50, color: GREEN, poses: ['yell', 'yell_wide'] },
      { x: 620, color: BLUE, poses: ['cash', 'cash_high'] },
      { x: 700, color: RED, poses: ['film', 'film_high'] },
    ],
    340,
  );
  drawSpeech(pen, -12, 124, ['FIFTY ON BLUE!', 'DOUBLE IT!', 'PAY UP!'], 1900);

  // The high rollers and their dates
  drawCouple(pen, -560, { suit: 0x4b5563, dress: 0xe25b6a, hair: 0xf0d27a });
  drawCouple(pen, 354, { suit: 0x7c5a86, dress: 0x4fb39a, hair: 0x6b3f22 });

  // The dog, straining at its chain
  drawCrowd(pen, [{ x: 150, color: INK, poses: ['yell', 'yell_wide'] }], 340);
  drawDog(pen, 234, { coat: 0x8b8f98, ink: 0x374151, words: 'GRRR!', leash: [[-20, 52], [-54, 70]] });

  drawRopes(pen);
}

/** A rich man in a suit and hat, with a cigar and a gold chain, and a glamorous date on his arm. */
function drawCouple(pen: Pen, x: number, look: { suit: number; dress: number; hair: number }): void {
  const g = pen.makeGraphics();
  const line = (x1: number, up1: number, x2: number, up2: number, color: number, width = 3.2): void =>
    pen.line(x + x1, up1, x + x2, up2, color, width, 0.95, g);
  const face = (dx: number, up: number): void => {
    g.fillStyle(WHITE, 1).fillCircle(x + dx, pen.toY(up), 11);
    g.lineStyle(2.6, INK, 0.9).strokeCircle(x + dx, pen.toY(up), 11);
    g.fillStyle(INK, 1).fillCircle(x + dx - 2, pen.toY(up + 1), 1.5).fillCircle(x + dx + 5, pen.toY(up + 1), 1.5);
  };

  // His suit, open over a shirt, with the chain across it
  line(-9, 42, -12, 0, INK);
  line(7, 42, 10, 0, INK);
  pen.shape([[x - 15, 78], [x + 15, 78], [x + 18, 36], [x - 18, 36]], look.suit, INK, 2.4, g);
  pen.shape([[x - 6, 78], [x + 6, 78], [x, 54]], WHITE, INK, 1.5, g);
  line(-7, 76, 0, 62, GOLD, 3);
  line(0, 62, 7, 76, GOLD, 3);
  line(-15, 74, -27, 56, INK);
  line(-27, 56, -22, 82, INK);
  for (const lean of [-7, 0, 7]) {
    line(-22, 82, -22 + lean, 99, GREEN, 6);
  }
  face(0, 91);
  line(-17, 99, 17, 99, INK, 4);
  pen.shape([[x - 11, 100], [x - 9, 114], [x + 9, 114], [x + 11, 100]], look.suit, INK, 2.2, g);
  line(8, 86, 21, 84, AMBER, 4);
  line(22, 86, 26, 96, PENCIL, 1.6);

  // Her: big hair, a long dress, heels, earrings and a fur stole
  const her = 47;
  g.fillStyle(look.hair, 1);
  g.fillEllipse(x + her - 2, pen.toY(88), 36, 40);
  g.fillEllipse(x + her - 12, pen.toY(70), 16, 34);
  line(her - 4, 26, her - 7, 5, INK, 2.8);
  line(her + 6, 26, her + 8, 5, INK, 2.8);
  for (const foot of [-7, 8]) {
    line(her + foot, 5, her + foot + 9, 0, look.dress, 3.6);
    line(her + foot, 6, her + foot - 1, 0, look.dress, 2);
  }
  pen.shape(
    [[x + her - 11, 76], [x + her + 11, 76], [x + her + 6, 58], [x + her + 14, 42], [x + her + 17, 16], [x + her - 15, 16], [x + her - 13, 42], [x + her - 6, 58]],
    look.dress, INK, 2.3, g,
  );
  line(her - 13, 76, her + 13, 73, WHITE, 8);
  line(her - 11, 74, 15, 62, INK, 2.8);
  line(her + 11, 74, her + 25, 60, INK, 2.8);
  line(her + 25, 60, her + 9, 50, INK, 2.8);
  face(her, 91);
  line(her + 1, 86, her + 6, 86, RED, 3);
  g.fillStyle(GOLD, 1).fillCircle(x + her - 9, pen.toY(82), 2.8).fillCircle(x + her + 11, pen.toY(82), 2.8);
}

/** Three ropes between posts, in front of the crowd. */
function drawRopes(pen: Pen): void {
  const g = pen.makeGraphics();
  for (const [up, color] of [[34, BLUE], [60, WHITE], [86, RED]] as const) {
    g.lineStyle(6, INK, 0.75).lineBetween(pen.left, pen.toY(up), pen.right, pen.toY(up));
    g.lineStyle(3.4, color, 1).lineBetween(pen.left, pen.toY(up), pen.right, pen.toY(up));
  }
  for (let x = pen.left; x <= pen.right; x += 450) {
    pen.shape([[x - 7, 0], [x - 7, 104], [x + 7, 104], [x + 7, 0]], METAL, INK, 2.6, g);
    g.fillStyle(RED, 1).fillCircle(x, pen.toY(108), 7);
  }
}

// --- Fight 4: a car meet ------------------------------------------------------------------------

interface ShowCar {
  x: number;
  paint: number;
  glow: number;
  art: 'stripes' | 'flames' | 'stars' | 'two_tone';
  hoodUp?: boolean;
}

export function drawCarMeet(pen: Pen): void {
  const { left, right } = pen;
  drawSlabs(pen, PENCIL);
  // The closed shops behind the parking lot
  pen.box(-1500, 30, 3000, 150, CONCRETE, INK, 2.6);
  pen.box(-1510, 176, 3020, 20, BRICK, INK, 2.4);
  for (const [i, x] of [-1080, -790, -500, -210, 80, 370, 660, 950].entries()) {
    pen.box(x + 14, 34, 190, 88, i % 3 === 1 ? 0xb8bec6 : GLASS, INK, 2.2);
    if (i % 3 === 1) {
      for (let up = 46; up < 120; up += 12) {
        pen.line(x + 15, up, x + 203, up, INK, 1.3, 0.6);
      }
    }
    pen.box(x + 222, 34, 46, 96, WOOD, INK, 2.2);
    pen.text(x + 110, 149, ['TIRES', 'NOODLES', 'LAUNDRY', 'PARTS', 'DONUTS', 'VIDEO', 'PAWN', 'PIZZA'][i], 24, '#6b7280');
  }
  pen.wash(-1500, 0, 3000, 30, 0xcfcdc8);
  pen.line(-1500, 30, 1500, 30, INK, 1.8, 0.7);
  for (let x = -900; x <= 900; x += 225) {
    pen.line(x, 28, x - 26, 0, WHITE, 5, 1);
  }

  // Lamps with strings of lights, and the banner
  const posts = [-900, -450, 0, 450, 900];
  for (const [i, x] of posts.entries()) {
    pen.line(x, 0, x, 300, INK, 4.5);
    pen.box(x - 26, 298, 52, 11, LAMP, INK, 2.2);
    const next = posts[i + 1];
    if (next !== undefined) {
      let [fromX, fromUp] = [x, 286];
      for (let at = 1; at <= 9; at++) {
        const share = at / 9;
        const toX = x + (next - x) * share;
        const toUp = 286 - Math.sin(Math.PI * share) * 42;
        pen.line(fromX, fromUp, toX, toUp, INK, 1.5, 0.8);
        if (at < 9) {
          pen.circle(toX, toUp - 6, 5.5, [YELLOW, 0xf4a6a6, 0xa6d4f4, 0xb8e6c1][at % 4], INK, 1.4);
        }
        [fromX, fromUp] = [toX, toUp];
      }
    }
  }
  pen.box(-174, 198, 348, 42, 0x4b3b78, INK, 2.8);
  pen.text(0, 219, 'MIDNIGHT CAR MEET', 30, '#f7d36b').setStroke('#1f2937', 4);

  // Speakers on the go
  for (const x of [-236, 196]) {
    pen.box(x, 6, 46, 92, 0x6b7280, INK, 2.6);
    pen.circle(x + 23, 74, 11, METAL, INK, 2.2);
    pen.circle(x + 23, 34, 17, METAL, INK, 2.2);
    pen.circle(x + 23, 34, 6, 0x4b5563, INK, 1.6);
  }

  const cars: readonly ShowCar[] = [
    { x: -720, paint: 0x6fb7e9, glow: 0xe879f9, art: 'stars', hoodUp: true },
    { x: -20, paint: 0xf4a24c, glow: 0x22d3ee, art: 'stripes', hoodUp: true },
    { x: 690, paint: 0x8fd694, glow: 0xf59e0b, art: 'two_tone' },
    { x: -1160, paint: 0xe87f9b, glow: 0x22d3ee, art: 'stripes' },
    { x: 1150, paint: 0xe3574f, glow: 0xe879f9, art: 'flames' },
  ];
  for (const car of cars) {
    drawShowCar(pen, car);
  }

  drawCrowd(
    pen,
    [
      { x: -560, color: GREEN, poses: ['film', 'film_high'] },
      { x: -300, color: PURPLE, poses: ['yell', 'watch'] },
      { x: -182, color: RED, poses: ['film_high', 'film'] },
      { x: 154, color: BLUE, poses: ['yell_wide', 'yell'] },
      { x: 274, color: AMBER, poses: ['watch', 'film'] },
      { x: 348, color: GREEN, poses: ['cash', 'cash_high'] },
      { x: 524, color: INK, poses: ['film', 'film_high'] },
      { x: 846, color: PURPLE, poses: ['yell', 'yell_wide'] },
    ],
    450,
  );
  drawSpeech(pen, 178, 130, ['WATCH THE PAINT!', 'NOT MY CAR!', 'OHHHH!'], 2000);
  // Cones close off both ends
  for (const end of [left, right]) {
    for (const at of [-24, 24]) {
      const x = end + at;
      pen.shape([[x - 17, 4], [x - 4, 46], [x + 4, 46], [x + 17, 4]], 0xf2a065, INK, 2.2);
      pen.line(x - 11, 22, x + 11, 22, WHITE, 6, 1);
    }
  }
}

/** A low sports car with a big wing, wide wheels, a paint job and a glow underneath. */
function drawShowCar(pen: Pen, { x, paint, glow, art, hoodUp }: ShowCar): void {
  const base = 12;
  const at = (dx: number, up: number): [number, number] => [x + dx, base + up];
  pen.g.fillStyle(glow, 0.5).fillEllipse(x, pen.toY(base + 2), 250, 24);
  pen.shape([at(-64, 42), at(-34, 68), at(18, 70), at(56, 42)], paint, INK, 2.5);
  pen.shape([at(-51, 43), at(-30, 62), at(-8, 64), at(-8, 43)], GLASS, INK, 1.8);
  pen.shape([at(0, 43), at(0, 64), at(16, 64), at(42, 43)], GLASS, INK, 1.8);
  pen.shape([at(-120, 12), at(-124, 38), at(-112, 46), at(-62, 45), at(54, 45), at(100, 36), at(126, 22), at(128, 10), at(-112, 8)], paint, INK, 2.6);
  switch (art) {
    case 'stripes':
      for (const up of [34, 25]) {
        pen.shape([at(-121, up), at(104, up - 3), at(110, up - 7), at(-121, up - 5)], WHITE, INK, 1.2);
      }
      break;
    case 'flames':
      pen.shape([at(124, 24), at(84, 38), at(34, 36), at(60, 30), at(10, 28), at(50, 22), at(20, 14), at(124, 12)], YELLOW, INK, 1.6);
      break;
    case 'stars':
      for (const [dx, up, size] of [[-92, 30, 8], [-50, 24, 10], [-6, 30, 7], [34, 24, 10]] as const) {
        pen.line(...at(dx - size, up), ...at(dx + size, up), WHITE, 3, 1);
        pen.line(...at(dx, up - size), ...at(dx, up + size), WHITE, 3, 1);
      }
      break;
    case 'two_tone':
      pen.shape([at(-120, 12), at(-122, 28), at(-20, 22), at(40, 32), at(126, 20), at(128, 10), at(-112, 8)], 0x6d4fa3, INK, 1.6);
      break;
  }
  // The wing, and the engine on show
  pen.line(...at(-104, 46), ...at(-110, 66), INK, 3);
  pen.line(...at(-90, 46), ...at(-94, 66), INK, 3);
  pen.shape([at(-132, 70), at(-129, 76), at(-80, 71), at(-80, 65)], paint, INK, 2);
  if (hoodUp) {
    pen.shape([at(58, 45), at(64, 50), at(106, 92), at(112, 86)], paint, INK, 2.2);
    pen.box(x + 70, base + 40, 32, 13, METAL, INK, 1.8);
    pen.line(...at(76, 53), ...at(76, 60), RED, 4);
    pen.line(...at(92, 52), ...at(92, 58), RED, 4);
  }
  pen.circle(...at(117, 27), 5, LAMP, INK, 1.6);
  for (const dx of [-80, 80]) {
    pen.circle(...at(dx, 7), 19, 0x4b5563, INK, 2.6);
    pen.circle(...at(dx, 7), 13, WHITE, INK, 1.7);
    for (let spoke = 0; spoke < 5; spoke++) {
      const angle = (spoke * Math.PI * 2) / 5;
      pen.line(...at(dx, 7), ...at(dx + Math.cos(angle) * 12, 7 + Math.sin(angle) * 12), INK, 2);
    }
  }
}

// --- Fight 5: a New York rooftop ----------------------------------------------------------------

export function drawRooftop(pen: Pen): void {
  const { left, right } = pen;
  drawManhattan(pen);
  drawBridge(pen);

  // The roof, and the low brick wall around it
  pen.wash(left, -FLOOR_DEPTH, right - left, FLOOR_DEPTH, TAR);
  for (let x = left; x <= right; x += 120) {
    pen.line(x + 8, -3, x - 10, -FLOOR_DEPTH, INK, 1.2, 0.3);
  }
  pen.box(left, 0, right - left, 54, BRICK, INK, 2.6);
  drawBricks(pen, left, 0, right - left, 52, INK);
  pen.box(left - 6, 54, right - left + 12, 11, CONCRETE, INK, 2.4);

  drawWaterTower(pen, -690);

  // The way up
  pen.box(40, 0, 190, 168, BRICK, INK, 2.8);
  drawBricks(pen, 40, 0, 190, 160, INK);
  pen.shape([[26, 168], [34, 184], [248, 192], [248, 176]], CONCRETE, INK, 2.4);
  pen.box(74, 0, 66, 124, 0x9aa5ad, INK, 2.5);
  pen.circle(128, 60, 4, METAL, INK, 1.6);
  pen.text(107, 96, 'ROOF', 18, '#1f2937');
  pen.circle(107, 142, 8, LAMP, INK, 2);
  pen.text(185, 110, 'NYC', 32, '#1d4ed8', -10);

  // Chimneys, vents, an aerial, a dish and the neighbors' washing
  for (const [x, high] of [[-250, 118], [-206, 96], [560, 126]] as const) {
    pen.box(x, 0, 34, high, BRICK, INK, 2.4);
    pen.box(x - 5, high, 44, 10, CONCRETE, INK, 2);
  }
  pen.line(330, 0, 330, 210, INK, 3.4);
  for (const [up, reach] of [[204, 20], [188, 28], [172, 36]]) {
    pen.line(330 - reach, up, 330 + reach, up, INK, 2.4);
  }
  pen.line(-560, 0, -560, 138, INK, 3.4);
  pen.line(-300, 0, -300, 138, INK, 3.4);
  pen.line(-560, 134, -430, 122, INK, 1.7);
  pen.line(-430, 122, -300, 134, INK, 1.7);
  pen.shape([[-532, 131], [-490, 127], [-494, 84], [-530, 86]], 0xf4b9b9, INK, 2);
  pen.shape([[-470, 125], [-456, 78], [-446, 78], [-443, 106], [-438, 78], [-428, 78], [-426, 122]], 0xa9c3e6, INK, 2);
  pen.shape([[-396, 124], [-340, 129], [-342, 74], [-394, 72]], WHITE, INK, 2);
  pen.shape([[792, 66], [776, 104], [804, 126], [836, 116]], WHITE, INK, 2.4);
  pen.line(806, 96, 834, 92, INK, 2.2);
  pen.line(806, 66, 806, 90, INK, 3);

  // Pigeons on the wall, who keep an eye on things
  pen.animate(
    [0, 1].map((i) => {
      const g = pen.makeGraphics();
      for (const x of [-150, -122, -60, 272, 384, 480, 700, 730]) {
        drawPigeon(pen, g, x, 65, (Math.abs(x) + i) % 2 === 0);
      }
      return g;
    }),
    520,
  );
  // Two neighbors came up to see
  drawCrowd(
    pen,
    [
      { x: -20, color: PURPLE, poses: ['watch', 'yell'], scale: 0.95 },
      { x: 268, color: GREEN, poses: ['film', 'film_high'], scale: 0.95 },
    ],
    560,
  );
  // Nothing past the edges but the street far below
  for (const [x, way] of [[left, -1], [right, 1]] as const) {
    pen.box(x - 12, 0, 24, 92, BRICK, INK, 2.6);
    pen.box(x - 17, 92, 34, 11, CONCRETE, INK, 2.2);
    pen.line(x + way * 16, 0, x + way * 16, -FLOOR_DEPTH, INK, 2.4);
  }
}

/** The towers across the way, paler than what is near. */
function drawManhattan(pen: Pen): void {
  const tones = [0xd5dbe3, 0xdcd6e0, 0xe0dacd, 0xd3ddda];
  const blocks: readonly (readonly [number, number, number])[] = [
    [-1500, 150, 210], [-1340, 110, 300], [-1210, 140, 240], [-1060, 120, 330], [-930, 110, 220], [-810, 130, 290], [-540, 110, 250],
    [-425, 90, 318], [-120, 120, 236], [215, 110, 262], [330, 130, 322], [640, 100, 246], [745, 130, 306], [885, 120, 228], [1010, 140, 340], [1160, 120, 250], [1290, 160, 300],
  ];
  for (const [i, [x, width, height]] of blocks.entries()) {
    pen.box(x, 0, width, height, tones[i % tones.length], PENCIL, 2, 0.7);
    for (let up = height - 26; up > 76; up -= 30) {
      for (let at = 16; at < width - 14; at += 25) {
        pen.wash(x + at, up, 11, 15, (i + at + up) % 4 === 0 ? LAMP : WHITE);
      }
    }
  }
  // One stepped tower with a mast, and one with a crown of arches
  for (const [width, from, to] of [[128, 0, 280], [96, 280, 350], [62, 350, 392], [30, 392, 414]]) {
    pen.box(-270 - width / 2 + 10, from, width, to - from, 0xd9dde6, PENCIL, 2.2, 0.8);
  }
  pen.line(-260, 414, -260, 478, PENCIL, 3);
  for (let up = 90; up < 340; up += 26) {
    for (const at of [-34, -12, 10, 32]) {
      pen.wash(-260 + at - 4, up, 8, 14, (up + at) % 3 === 0 ? LAMP : WHITE);
    }
  }
  pen.box(500, 0, 104, 300, 0xdfd9d2, PENCIL, 2.2, 0.8);
  pen.shape([[506, 300], [520, 346], [540, 384], [552, 462], [564, 384], [584, 346], [598, 300]], 0xe6e3dc, PENCIL, 2.2);
  for (const [up, half] of [[306, 34], [328, 24], [352, 14]]) {
    pen.line(552 - half, up, 552, up + 24, PENCIL, 2, 0.8);
    pen.line(552, up + 24, 552 + half, up, PENCIL, 2, 0.8);
  }
  for (let up = 80; up < 290; up += 28) {
    for (const at of [14, 40, 66]) {
      pen.wash(500 + at, up, 11, 15, (up + at) % 3 === 0 ? LAMP : WHITE);
    }
  }
}

/** A suspension bridge in the gap between the towers. */
function drawBridge(pen: Pen): void {
  const [from, to] = [0, 215];
  pen.line(from, 104, to, 104, PENCIL, 4, 0.7);
  for (const x of [48, 168]) {
    pen.box(x - 9, 66, 18, 134, 0xdccfc0, PENCIL, 2, 0.8);
  }
  let previous: [number, number] = [48, 196];
  for (let i = 1; i <= 8; i++) {
    const share = i / 8;
    const next: [number, number] = [48 + 120 * share, 196 - Math.sin(Math.PI * share) * 76];
    pen.line(...previous, ...next, PENCIL, 2, 0.8);
    pen.line(next[0], next[1], next[0], 104, PENCIL, 1.1, 0.6);
    previous = next;
  }
}

function drawWaterTower(pen: Pen, x: number): void {
  for (const at of [-44, -15, 15, 44]) {
    pen.line(x + at * 1.1, 0, x + at, 138, INK, 4);
  }
  pen.line(x - 48, 20, x + 46, 120, INK, 2);
  pen.line(x + 48, 20, x - 46, 120, INK, 2);
  pen.line(x - 47, 70, x + 47, 70, INK, 2.4);
  pen.box(x - 60, 138, 120, 11, WOOD, INK, 2.4);
  pen.box(x - 53, 149, 106, 108, 0xcfa679, INK, 2.8);
  for (let at = -40; at < 50; at += 14) {
    pen.line(x + at, 150, x + at, 256, INK, 1.3, 0.55);
  }
  for (const up of [172, 204, 236]) {
    pen.line(x - 53, up, x + 53, up, INK, 2.4);
  }
  pen.shape([[x - 62, 257], [x, 306], [x + 62, 257]], 0xb98d66, INK, 2.8);
}

function drawPigeon(pen: Pen, g: Phaser.GameObjects.Graphics, x: number, up: number, isPecking: boolean): void {
  g.fillStyle(0x94a3b8, 1).fillEllipse(x, pen.toY(up + 9), 19, 11);
  const [headX, headUp] = isPecking ? [x + 11, up + 7] : [x + 8, up + 18];
  pen.line(x + 5, up + 11, headX, headUp, 0x64748b, 5, 1, g);
  g.fillStyle(0x64748b, 1).fillCircle(headX, pen.toY(headUp), 4.4);
  pen.line(headX + 3, headUp, headX + 9, headUp - 2, AMBER, 2, 1, g);
  pen.line(x - 8, up + 10, x - 17, up + 6, 0x64748b, 3.4, 1, g);
  pen.line(x - 1, up + 4, x - 1, up, AMBER, 1.7, 1, g);
  pen.line(x + 3, up + 4, x + 3, up, AMBER, 1.7, 1, g);
}
