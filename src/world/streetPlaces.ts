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

const BRICK = 0xd9a892;
const BROWNSTONE = 0xc9a083;
const CONCRETE = 0xdcd8ce;
const DIRT = 0xd8c19c;
const COFFEE = 0xb98d66;

/** Poses for a crowd, swapping between two drawings. */
function drawCrowd(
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

function drawSlabs(pen: Pen, color: number): void {
  const { left, right } = pen;
  pen.wash(left - BEYOND, -FLOOR_DEPTH, right - left + BEYOND * 2, FLOOR_DEPTH, color, 0.35);
  for (let x = left; x <= right; x += 120) {
    pen.line(x + 8, -3, x - 10, -FLOOR_DEPTH, INK, 1.5, 0.5);
  }
}

/** Runs of short lines that read as brickwork without drawing every brick. */
function drawBricks(pen: Pen, x: number, up: number, width: number, height: number, color: number): void {
  for (let row = 0; row * 26 < height - 14; row++) {
    for (let at = (row % 3) * 31 + 12; at < width - 34; at += 96) {
      pen.line(x + at, up + 12 + row * 26, x + at + 24, up + 12 + row * 26, color, 1.2, 0.35);
    }
  }
}

function drawChainLink(pen: Pen, from: number, to: number, height: number): void {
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

// --- Fight 1: in front of brownstones -----------------------------------------------------------

export function drawSidewalk(pen: Pen): void {
  const { left, right } = pen;
  drawSlabs(pen, CONCRETE);
  const width = 300;
  const walls = [BROWNSTONE, BRICK, 0xcfc0a6];
  // They carry on past both ends of the street
  for (let i = -3; i < 9; i++) {
    drawBrownstone(pen, left + i * width, width, walls[(i + 3) % walls.length], 395 + ((i + 3) % 2) * 28, i + 3);
  }
  for (const x of [left, right]) {
    pen.line(x, 0, x, 196, INK, 5);
    pen.line(x, 196, x + (x < 0 ? 30 : -30), 210, INK, 3.4);
    pen.circle(x + (x < 0 ? 34 : -34), 202, 9, 0xfff4c2, INK, 2);
  }
  // Someone watches from a stoop, and someone from a window
  drawCrowd(
    pen,
    [
      { x: -118, up: 44, color: GREEN, poses: ['watch', 'yell'], scale: 0.85 },
      { x: 512, up: 44, color: PURPLE, poses: ['film', 'film_high'], scale: 0.85 },
    ],
    560,
  );
}

function drawBrownstone(pen: Pen, x: number, width: number, wall: number, height: number, index: number): void {
  pen.box(x, 0, width, height, wall, INK, 2.4);
  drawBricks(pen, x, 60, width, height - 70, INK);
  // The cornice along the roof
  pen.box(x - 5, height - 4, width + 10, 20, WOOD, INK, 2.4);
  for (let at = 16; at < width; at += 34) {
    pen.box(x + at, height - 16, 11, 12, WOOD, INK, 1.5);
  }
  const window = (wx: number, up: number, w: number, h: number): void => {
    pen.box(wx, up, w, h, GLASS, INK, 2.2);
    pen.line(wx, up + h / 2, wx + w, up + h / 2, INK, 1.8);
    pen.box(wx - 6, up + h, w + 12, 9, WHITE, INK, 1.8);
    pen.box(wx - 5, up - 7, w + 10, 7, WHITE, INK, 1.8);
  };
  for (const at of [38, 124, 210]) {
    window(x + at, 284, 52, 78);
  }
  window(x + 38, 150, 52, 88);
  window(x + 112, 150, 52, 88);

  // The stoop goes up to a door at the right
  const door = x + 232;
  pen.box(door - 34, 56, 68, 142, WHITE, INK, 2.4);
  pen.box(door - 25, 56, 50, 118, [GREEN, BLUE, RED][index % 3], INK, 2.2);
  pen.wash(door - 24, 57, 48, 116, WHITE, 0.35);
  pen.box(door - 15, 122, 30, 42, GLASS, INK, 1.6);
  pen.circle(door + 17, 104, 3, YELLOW, INK, 1.4);
  pen.text(door, 186, String(114 + index * 2), 15, '#1f2937');
  for (let step = 0; step < 4; step++) {
    pen.box(door - 74 + step * 11, 0, 148 - step * 22, 14 * (step + 1), CONCRETE, INK, 1.9);
    pen.wash(door - 73 + step * 11, 1, 146 - step * 22, 14 * (step + 1) - 2, CONCRETE);
  }
  for (const side of [-1, 1]) {
    pen.line(door + side * 74, 0, door + side * 74, 44, INK, 3);
    pen.line(door + side * 74, 44, door + side * 36, 98, INK, 3);
    pen.line(door + side * 55, 20, door + side * 55, 71, INK, 2);
  }
  // Railings and a bush in front of the basement window
  pen.box(x + 40, 14, 92, 34, GLASS, INK, 1.8);
  for (let at = 18; at < 152; at += 13) {
    pen.line(x + at, 0, x + at, 46, INK, 2, 0.8);
  }
  pen.line(x + 12, 40, x + 156, 40, INK, 2.4);
}

// --- Fight 2: an empty lot ----------------------------------------------------------------------

export function drawEmptyLot(pen: Pen): void {
  const { left, right } = pen;
  // Dirt, weeds, and the blank sides of the buildings next door
  pen.wash(left - BEYOND, -FLOOR_DEPTH, right - left + BEYOND * 2, FLOOR_DEPTH, DIRT, 0.55);
  pen.box(-1500, 0, 560, 330, BRICK, INK, 2.6);
  drawBricks(pen, -1500, 0, 560, 320, INK);
  pen.box(940, 0, 560, 370, BROWNSTONE, INK, 2.6);
  drawBricks(pen, 940, 0, 560, 360, INK);
  pen.wash(-940, 0, 1880, 26, DIRT, 0.35);
  drawChainLink(pen, -940, 940, 172);
  pen.box(-120, 92, 150, 54, WHITE, RED, 2.6);
  pen.text(-45, 119, 'NO TRESPASSING', 19, '#b91c1c', -2);
  pen.box(470, 96, 120, 62, WHITE, INK, 2.2);
  pen.text(530, 127, 'FOR SALE\nSINCE 1987', 16, '#1f2937', 2);

  // Two people who live here, by their tent and a fire in a drum
  pen.shape([[-312, 0], [-246, 84], [-160, 0]], 0xb9cbd6, INK, 2.6);
  pen.shape([[-262, 0], [-246, 84], [-222, 0]], 0x8fa7b5, INK, 1.8);
  pen.box(-98, 0, 40, 46, METAL, INK, 2.4);
  pen.line(-98, 30, -58, 30, INK, 1.8);
  pen.line(-98, 15, -58, 15, INK, 1.8);
  pen.animate(
    [0, 1].map((i) => {
      const g = pen.makeGraphics();
      const tip = i === 0 ? -6 : 7;
      for (const [x, high, color] of [[-88, 66, RED], [-78, 80, AMBER], [-67, 68, RED]] as const) {
        pen.line(x - 6, 47, x + tip * 0.6, high + tip * 0.5, color, 3.2, 0.9, g);
        pen.line(x + 6, 47, x + tip * 0.6, high + tip * 0.5, color, 3.2, 0.9, g);
      }
      return g;
    }),
    190,
  );
  drawCrowd(
    pen,
    [
      { x: -140, color: AMBER, poses: ['sit', 'sit_point'] },
      { x: -28, color: GREEN, poses: ['watch', 'yell'] },
    ],
    620,
  );
  // The milk crate one of them sits on
  pen.box(-156, 0, 30, 20, 0x9fb7d9, INK, 2);

  drawDog(pen, 188);

  // Junk: an old mattress, a washing machine, bags, cans and weeds
  pen.shape([[-760, 0], [-742, 128], [-694, 122], [-716, 0]], WHITE, INK, 2.4);
  pen.line(-738, 20, -724, 108, BLUE, 2, 0.5);
  pen.box(694, 0, 74, 88, WHITE, INK, 2.6);
  pen.circle(731, 38, 23, GLASS, INK, 2.4);
  pen.line(700, 72, 762, 72, INK, 1.8);
  pen.circle(754, 79, 3, RED, INK, 1.4);
  for (const [x, size] of [[448, 24], [486, 18], [-640, 22]] as const) {
    pen.circle(x, size * 0.85, size, 0x6b7280, INK, 2.4);
    pen.line(x - 5, size * 1.8, x + 7, size * 2.2, INK, 3);
  }
  for (const x of [-860, -590, -350, 84, 276, 420, 660, 830]) {
    for (const [dx, high] of [[-9, 20], [-2, 28], [6, 23], [12, 14]]) {
      pen.line(x, 0, x + dx, high, GREEN, 2, 0.75);
    }
  }
}

/** Barks with its whole body. */
function drawDog(pen: Pen, x: number): void {
  const frames = [0, 1].map((i) => {
    const g = pen.makeGraphics();
    const line = (x1: number, up1: number, x2: number, up2: number, width = 3.4): void =>
      pen.line(x + x1, up1, x + x2, up2, 0x7c4a21, width, 0.95, g);
    const lift = i * 5;
    g.fillStyle(COFFEE, 1);
    g.fillEllipse(x + 2, pen.toY(33 + lift * 0.5), 58, 21);
    line(-26, 36, 28, 37 + lift, 4);
    line(-25, 27, 26, 27 + lift, 3);
    for (const [leg, foot] of [[-23, -27], [-17, -14], [20, 19], [26, 30]]) {
      line(leg, 29, foot, leg > 0 ? lift : 0);
    }
    // Tail up, head forward, and the jaw open on the bark
    line(-27, 37, -40, 56 + lift);
    g.fillStyle(COFFEE, 1);
    g.fillCircle(x - 38 + 76, pen.toY(50 + lift), 12);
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
  const bark = pen.text(x + 92, 84, 'WOOF!', 24, '#b91c1c', -8);
  pen.animate([frames[0], [frames[1], bark]], 340);
  // Tied to the fence
  pen.line(x + 28, 40, x - 40, 14, INK, 1.6, 0.7);
  pen.line(x - 40, 14, x - 78, 60, INK, 1.6, 0.7);
}

// --- Fight 3: a graffiti tunnel -----------------------------------------------------------------

export function drawTunnel(pen: Pen): void {
  const { left, right } = pen;
  const width = right - left;
  pen.wash(left - BEYOND, 0, width + BEYOND * 2, CEILING + BEYOND, CONCRETE);
  pen.wash(left - BEYOND, CEILING - 30, width + BEYOND * 2, BEYOND + 30, PENCIL, 0.28);
  pen.wash(left - BEYOND, -FLOOR_DEPTH, width + BEYOND * 2, FLOOR_DEPTH, PENCIL, 0.3);
  pen.line(left - BEYOND, CEILING - 30, right + BEYOND, CEILING - 30, INK, 3.4);
  pen.line(left - BEYOND, CEILING - 46, right + BEYOND, CEILING - 46, INK, 2);
  // Ribs of the tunnel, with lamps and a pipe between
  for (let x = left - 300; x <= right + 300; x += 300) {
    pen.box(x - 13, 0, 26, CEILING - 46, 0xcbc6ba, INK, 2.2);
    pen.shape([[x - 13, CEILING - 84], [x + 13, CEILING - 84], [x + 44, CEILING - 46], [x - 44, CEILING - 46]], 0xcbc6ba, INK, 2.2);
    pen.box(x + 112, CEILING - 58, 76, 12, 0xfff4c2, INK, 2);
    pen.shape([[x + 112, CEILING - 58], [x + 188, CEILING - 58], [x + 224, CEILING - 130], [x + 76, CEILING - 130]], 0xefe9d2, 0xefe9d2, 1);
  }
  pen.line(left - 400, 252, right + 400, 252, PENCIL, 7, 0.75);
  for (const x of [-700, -260, 130, 560]) {
    pen.line(x, 222, x + 34, 208, PENCIL, 1.5, 0.6);
    pen.line(x + 34, 208, x + 28, 186, PENCIL, 1.5, 0.6);
  }

  // The graffiti, biggest first
  const tag = (x: number, up: number, words: string, size: number, fill: string, edge: string, angle: number): void => {
    pen.text(x, up, words, size, fill, angle).setStroke(edge, size * 0.17).setShadow(size * 0.06, size * 0.06, edge, 0, true, false);
  };
  pen.circle(-742, 120, 62, 0xf4b6c6, PURPLE, 3);
  tag(-742, 120, 'BOOM', 62, '#f5c542', '#7e22ce', -9);
  tag(-450, 128, 'STREETS', 82, '#7cc4e8', '#1d3f7a', 3);
  tag(-148, 118, 'K.O.', 108, '#f08a8a', '#8f1d1d', -6);
  tag(152, 126, 'RISE', 92, '#9fe0b4', '#0b5a41', 5);
  tag(450, 132, 'NO FEAR', 74, '#f7b267', '#7c2d12', -4);
  tag(748, 120, 'X3', 104, '#c9a7f0', '#4c1d95', 8);
  // A crown, a star, an arrow, a heart and some drips
  pen.shape([[-188, 196], [-194, 236], [-170, 214], [-150, 242], [-130, 214], [-106, 236], [-112, 196]], YELLOW, AMBER, 3);
  pen.shape(starPoints(290, 66, 27), YELLOW, RED, 2.6);
  pen.shape(starPoints(-600, 54, 21), 0x9fe0b4, GREEN, 2.6);
  pen.line(560, 54, 636, 62, BLUE, 7, 0.75);
  pen.line(636, 62, 614, 80, BLUE, 7, 0.75);
  pen.line(636, 62, 612, 46, BLUE, 7, 0.75);
  for (const [x, up, length, color] of [
    [-484, 92, 34, BLUE], [-400, 94, 22, BLUE], [-170, 76, 38, RED], [-118, 72, 24, RED], [132, 88, 30, GREEN], [420, 100, 32, AMBER], [486, 96, 20, AMBER], [742, 78, 36, PURPLE],
  ] as const) {
    pen.line(x, up, x, up - length, color, 3.4, 0.6);
  }
  pen.text(-312, 204, 'JAY WAS HERE', 20, '#1f2937', -5);
  pen.text(24, 42, 'this way out  →', 20, '#1d4ed8', 3);
  pen.text(604, 196, 'fight club\ncancelled', 18, '#7e22ce', -3);

  // Junk along the foot of the wall: a shopping cart, boxes, bags, bottles and a puddle
  const cart = -270;
  pen.shape([[cart - 48, 80], [cart + 40, 72], [cart + 30, 32], [cart - 34, 32]], 0xeef1f3, INK, 2.4);
  for (const at of [-26, -6, 14]) {
    pen.line(cart + at, 77, cart + at * 0.8, 33, INK, 1.5, 0.7);
  }
  pen.line(cart - 42, 56, cart + 35, 52, INK, 1.5, 0.7);
  pen.line(cart - 48, 80, cart - 66, 90, INK, 3.4);
  pen.line(cart - 34, 32, cart - 38, 12, INK, 2.4);
  pen.line(cart - 38, 12, cart + 34, 12, INK, 2.4);
  pen.circle(cart - 32, 6, 6, METAL, INK, 2);
  pen.circle(cart + 30, 6, 6, METAL, INK, 2);
  pen.box(196, 0, 66, 44, WOOD, INK, 2.4);
  pen.line(229, 44, 229, 0, AMBER, 1.6);
  pen.shape([[196, 44], [176, 58], [214, 58], [229, 44]], WOOD, INK, 2);
  pen.box(-838, 0, 74, 34, WOOD, INK, 2.4);
  pen.circle(604, 20, 23, PENCIL, INK, 2.4);
  pen.line(600, 41, 611, 51, INK, 3);
  for (const x of [-96, -84, 560]) {
    pen.box(x, 0, 7, 17, 0x9cc5a5, INK, 1.6);
    pen.line(x + 3, 17, x + 3, 24, INK, 2.4);
  }
  pen.wash(20, -15, 130, 7, BLUE, 0.16);
  // Daylight past both ends
  for (const [x, way] of [[left, -1], [right, 1]] as const) {
    pen.wash(way < 0 ? x - BEYOND : x + 13, 0, BEYOND - 13, CEILING - 46, WHITE, 0.45);
  }
}

function starPoints(x: number, up: number, radius: number): [number, number][] {
  return Array.from({ length: 10 }, (_, i) => {
    const angle = (i * Math.PI) / 5 + Math.PI / 2;
    const reach = i % 2 === 0 ? radius : radius * 0.45;
    return [x + Math.cos(angle) * reach, up + Math.sin(angle) * reach];
  });
}

// --- Fight 4: a construction site ---------------------------------------------------------------

export function drawConstruction(pen: Pen): void {
  const { left, right } = pen;
  const steel = 0xd98a72;
  pen.wash(left - BEYOND, -FLOOR_DEPTH, right - left + BEYOND * 2, FLOOR_DEPTH, DIRT, 0.7);

  // A tower crane far back, holding a girder
  pen.box(560, 0, 26, 470, YELLOW, INK, 2);
  for (let up = 0; up < 460; up += 36) {
    pen.line(560, up, 586, up + 36, INK, 1.5, 0.7);
  }
  pen.box(150, 470, 640, 20, YELLOW, INK, 2);
  for (let x = 150; x < 780; x += 32) {
    pen.line(x, 470, x + 32, 490, INK, 1.4, 0.7);
  }
  pen.box(548, 440, 50, 32, WHITE, INK, 2);
  pen.box(730, 436, 54, 36, CONCRETE, INK, 2);
  pen.line(250, 470, 250, 366, INK, 1.8);
  pen.line(250, 366, 190, 336, INK, 1.6);
  pen.line(250, 366, 310, 336, INK, 1.6);
  pen.box(170, 322, 160, 14, steel, INK, 2);

  // The steel frame going up
  const beam = (x: number, up: number, width: number): void => {
    pen.box(x, up, width, 20, steel, INK, 2.2);
    pen.line(x, up + 5, x + width, up + 5, INK, 1.2, 0.6);
    pen.line(x, up + 15, x + width, up + 15, INK, 1.2, 0.6);
  };
  const columns = [-880, -700, -520, -340, -160];
  for (const [i, x] of columns.entries()) {
    pen.box(x - 9, 0, 18, i < 3 ? 430 : 300, steel, INK, 2.2);
    pen.line(x, 0, x, i < 3 ? 430 : 300, INK, 1.1, 0.5);
  }
  beam(-905, 138, 772);
  beam(-905, 278, 772);
  beam(-905, 408, 412);
  pen.line(-871, 158, -709, 278, INK, 2.6, 0.7);
  pen.line(-709, 158, -871, 278, INK, 2.6, 0.7);
  pen.line(-331, 158, -169, 278, INK, 2.6, 0.7);
  // Two of the crew stopped for lunch to watch
  drawCrowd(
    pen,
    [
      { x: -470, up: 158, color: BLUE, poses: ['watch', 'yell'], scale: 0.9 },
      { x: -410, up: 158, color: AMBER, poses: ['yell_wide', 'watch'], scale: 0.9 },
    ],
    480,
  );
  for (const x of [-470, -410]) {
    const hat = pen.makeGraphics();
    hat.fillStyle(YELLOW, 1);
    hat.fillEllipse(x, pen.toY(158 + 98 * 0.9 - 3), 25, 13);
    pen.line(x - 14, 158 + 79, x + 16, 158 + 79, INK, 2.6, 0.95, hat);
  }

  drawExcavator(pen, 40);

  // A dirt pile, pipes, cones and signs
  pen.shape([[640, 0], [690, 54], [742, 92], [800, 76], [860, 30], [890, 0]], DIRT, INK, 2.4);
  for (const [x, up] of [[700, 24], [752, 52], [800, 30], [768, 18]]) {
    pen.circle(x, up, 5, null, INK, 1.4, 0.6);
  }
  for (const [x, up] of [[-700, 17], [-664, 17], [-682, 48]]) {
    pen.circle(x, up, 17, METAL, INK, 2.4);
    pen.circle(x, up, 10, 0x9ca3af, INK, 1.6);
  }
  for (const x of [-262, 330, 480]) {
    pen.shape([[x - 17, 4], [x - 4, 46], [x + 4, 46], [x + 17, 4]], 0xf2a065, INK, 2.2);
    pen.line(x - 11, 22, x + 11, 22, WHITE, 6, 1);
    pen.line(x - 23, 2, x + 23, 2, INK, 4);
  }
  pen.box(-130, 66, 130, 70, YELLOW, INK, 2.6);
  pen.text(-65, 101, 'DANGER\nHARD HATS ONLY', 17, '#1f2937');
  pen.line(-112, 0, -112, 66, INK, 3);
  pen.line(-18, 0, -18, 66, INK, 3);
  // A striped barrier at each end
  for (const [x, way] of [[left, -1], [right, 1]] as const) {
    for (const up of [34, 78]) {
      const from = way < 0 ? x - 190 : x;
      pen.box(from, up, 190, 22, WHITE, INK, 2.2);
      for (let at = 8; at < 170; at += 36) {
        pen.shape([[from + at, up + 1], [from + at + 14, up + 1], [from + at + 24, up + 21], [from + at + 10, up + 21]], 0xf2a065, 0xf2a065, 1);
      }
    }
    pen.line(x, 0, x, 112, INK, 4.5);
    pen.line(x + way * 186, 0, x + way * 186, 112, INK, 4.5);
  }
}

function drawExcavator(pen: Pen, x: number): void {
  // Tracks
  pen.box(x - 10, 4, 210, 42, 0x8b929c, INK, 2.8);
  for (let i = 0; i < 5; i++) {
    pen.circle(x + 15 + i * 40, 24, 13, METAL, INK, 2);
  }
  // Body, cab and exhaust
  pen.shape([[x + 20, 52], [x + 20, 118], [x + 198, 118], [x + 212, 92], [x + 212, 52]], YELLOW, INK, 2.8);
  pen.box(x + 28, 104, 74, 88, YELLOW, INK, 2.6);
  pen.box(x + 38, 124, 54, 58, GLASS, INK, 2.2);
  pen.line(x + 46, 132, x + 62, 174, WHITE, 4, 0.8);
  pen.box(x + 158, 118, 10, 30, METAL, INK, 2);
  pen.text(x + 155, 84, 'DIG-88', 22, '#1f2937');
  // The arm, up and over to a bucket
  pen.shape([[x + 26, 92], [x + 16, 110], [x - 74, 226], [x - 56, 236], [x + 40, 118]], YELLOW, INK, 2.6);
  pen.shape([[x - 76, 234], [x - 54, 234], [x - 104, 104], [x - 120, 110]], YELLOW, INK, 2.6);
  pen.line(x - 20, 168, x - 70, 200, INK, 4);
  pen.circle(x - 64, 228, 8, METAL, INK, 2);
  pen.shape([[x - 126, 112], [x - 96, 106], [x - 92, 74], [x - 124, 58], [x - 146, 76]], METAL, INK, 2.6);
  for (const at of [-144, -134, -124]) {
    pen.line(x + at, 70, x + at - 4, 54, INK, 2.6);
  }
}

// --- Fight 5: a coffee shop ---------------------------------------------------------------------

export function drawCoffeeShop(pen: Pen): void {
  const { left, right } = pen;
  pen.room(COFFEE, 0.3, 90);
  // Wood panels to waist height
  pen.wash(left + 2, 9, right - left - 4, 92, WOOD, 0.6);
  for (let x = left + 50; x < right; x += 50) {
    pen.line(x, 9, x, 101, AMBER, 1.3, 0.4);
  }
  pen.line(left, 102, right, 102, INK, 2.6);

  // The front window, with its name the wrong way round from in here
  pen.box(-830, 96, 320, 176, GLASS, INK, 3);
  pen.wash(-828, 98, 316, 60, CONCRETE, 0.8);
  pen.box(-800, 158, 78, 90, BRICK, PENCIL, 1.5);
  pen.box(-716, 158, 92, 70, BROWNSTONE, PENCIL, 1.5);
  pen.line(-670, 96, -670, 272, INK, 2.6);
  pen.text(-670, 246, 'COFFEE', 42, '#7c4a21').setFlipX(true);
  pen.door(-440, WOOD, 'OPEN');

  // The bar: menu, shelves, machine, pastry case and counter
  const bar = -250;
  const barWidth = 560;
  for (const [i, x] of [-236, -56].entries()) {
    pen.box(x, 208, 168, 104, 0x6d7f78, INK, 2.8);
    pen.text(x + 84, 292, i === 0 ? 'COFFEE' : 'FOOD', 20, '#1f2937');
    pen.text(x + 84, 246, i === 0 ? 'Latte        4\nMocha        5\nKnockout     6' : 'Muffin        3\nBagel         4\nKnuckle roll  5', 17, '#1f2937');
  }
  for (const up of [214, 262]) {
    pen.box(132, up, 172, 7, WOOD, INK, 2);
    for (let i = 0; i < 7; i++) {
      const isJar = (i + up) % 3 === 0;
      pen.box(140 + i * 23, up + 7, 15, isJar ? 27 : 15, isJar ? COFFEE : WHITE, INK, 1.7);
    }
  }
  // The barista shouts from behind the bar
  const barista = -60;
  drawCrowd(pen, [{ x: barista, up: 50, color: GREEN, poses: ['yell', 'yell_wide'], scale: 1.1 }], 360);
  const lines = ['HEY! TAKE IT OUTSIDE!', "I'M CALLING THE COPS!", 'NOT THE TABLES!'];
  pen.animate(
    lines.map((words) => {
      const g = pen.makeGraphics();
      const width = words.length * 9.4 + 26;
      const from = barista + 36;
      g.fillStyle(WHITE, 1);
      g.fillRoundedRect(from, pen.toY(204), width, 34, 9);
      g.lineStyle(2.4, INK, 0.9);
      g.strokeRoundedRect(from, pen.toY(204), width, 34, 9);
      g.fillTriangle(from + 12, pen.toY(172), from + 28, pen.toY(172), from + 4, pen.toY(158));
      pen.line(from + 12, 170, from + 4, 158, INK, 2.4, 0.9, g);
      pen.line(from + 4, 158, from + 28, 170, INK, 2.4, 0.9, g);
      return [g, pen.text(from + width / 2, 187, words, 20, '#b91c1c').setDepth(g.depth + 0.1)];
    }),
    2100,
  );

  const counter = pen.makeGraphics();
  counter.fillStyle(0xd2ae85, 1).fillRect(bar, pen.toY(82), barWidth, 82);
  counter.fillStyle(WOOD, 1).fillRect(bar - 10, pen.toY(94), barWidth + 20, 13);
  for (const up of [0, 81, 94]) {
    pen.line(bar - (up > 0 ? 10 : 0), up, bar + barWidth + (up > 0 ? 10 : 0), up, INK, 2.6, 0.95, counter);
  }
  for (let x = bar; x <= bar + barWidth; x += 80) {
    pen.line(x, 2, x, 80, INK, 1.8, 0.7, counter);
  }
  // On the counter: the machine, a stack of cups, the till and the pastries
  const item = (x: number, up: number, width: number, height: number, fill: number): void => {
    counter.fillStyle(fill, 1).fillRect(x, pen.toY(up + height), width, height);
    pen.line(x, up, x, up + height, INK, 2.2, 0.95, counter);
    pen.line(x + width, up, x + width, up + height, INK, 2.2, 0.95, counter);
    pen.line(x, up + height, x + width, up + height, INK, 2.2, 0.95, counter);
    pen.line(x, up, x + width, up, INK, 2.2, 0.95, counter);
  };
  item(-226, 94, 104, 16, METAL);
  item(-226, 126, 104, 26, METAL);
  item(-220, 110, 12, 16, METAL);
  item(-140, 110, 12, 16, METAL);
  item(-190, 110, 14, 12, WHITE);
  pen.line(-182, 126, -182, 121, INK, 3, 0.95, counter);
  counter.fillStyle(RED, 1).fillCircle(-210, pen.toY(139), 3.4);
  for (let i = 0; i < 5; i++) {
    item(28 + i, 94 + i * 7, 17, 7, WHITE);
  }
  item(66, 94, 46, 26, METAL);
  item(72, 120, 34, 18, GLASS);
  item(150, 94, 136, 50, 0xe7f1f6);
  pen.line(150, 118, 286, 118, INK, 1.6, 0.8, counter);
  for (let i = 0; i < 5; i++) {
    for (const up of [100, 124]) {
      counter.fillStyle(i % 2 ? COFFEE : 0xe9b872, 1).fillEllipse(165 + i * 26, pen.toY(up), 18, 11);
    }
  }

  // Customers filming it all
  drawCrowd(
    pen,
    [
      { x: -345, color: PURPLE, poses: ['film', 'film_high'] },
      { x: 420, color: BLUE, poses: ['film_high', 'film'] },
      { x: 492, color: RED, poses: ['film', 'film'] },
      { x: 742, color: AMBER, poses: ['watch', 'film_high'] },
      { x: 812, color: INK, poses: ['film', 'film_high'] },
    ],
    640,
  );

  // Pictures, a plant and hanging lamps
  pen.box(372, 180, 94, 70, WHITE, INK, 2.4);
  pen.box(398, 196, 34, 30, COFFEE, INK, 2);
  pen.line(408, 232, 404, 242, PENCIL, 2);
  pen.line(422, 232, 418, 242, PENCIL, 2);
  pen.box(512, 190, 130, 62, WHITE, INK, 2.4);
  pen.text(577, 221, 'FREE WI-FI\nno fighting', 19, '#7c4a21', -2);
  pen.shape([[846, 0], [840, 40], [886, 40], [880, 0]], BRICK, INK, 2.4);
  for (const [dx, high] of [[-26, 92], [-10, 120], [6, 128], [20, 104], [-34, 66]]) {
    pen.line(863, 40, 863 + dx, high, GREEN, 4, 0.75);
  }
  for (const x of [-620, -360, 340, 620]) {
    pen.line(x, CEILING, x, 306, INK, 2);
    pen.shape([[x - 26, 286], [x - 12, 306], [x + 12, 306], [x + 26, 286]], YELLOW, INK, 2.2);
  }
}
