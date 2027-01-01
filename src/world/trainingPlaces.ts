import type Phaser from 'phaser';
import { STYLES } from '../data/styles';
import { SketchGraphics } from '../rendering/SketchGraphics';
import type { FightingStyle } from '../types';
import { BoxingRing, RING_HALF_WIDTH } from './BoxingRing';

type Ink = Phaser.GameObjects.Graphics;

const PAPER = 0xf6f2e7;
const INK = 0x1f2937;
const PENCIL = 0x6b7280;
const RED = 0xb91c1c;
const BLUE = 0x1d4ed8;
const AMBER = 0xb45309;
const GREEN = 0x047857;
const LEFT = -RING_HALF_WIDTH - 40;
const RIGHT = RING_HALF_WIDTH + 40;
const WIDTH = RIGHT - LEFT;
const FLOOR_HEIGHT = 40;

/** Draws where a style is trained. The scene removes the drawing when it ends. */
export function drawTrainingPlace(scene: Phaser.Scene, style: FightingStyle, groundY: number): void {
  if (STYLES[style].fistsOnly) {
    new BoxingRing(scene, groundY);
    return;
  }
  if (style === 'muay_thai') {
    new BoxingRing(scene, groundY, { ropes: [BLUE, RED, AMBER, BLUE], posts: [RED, BLUE], hasGarlands: true });
    return;
  }
  const g = scene.add.graphics();
  // In front of the page's own ground, and behind the fighters
  g.setDepth(12);
  switch (style) {
    case 'taekwondo':
      drawDojang(g, groundY);
      break;
    case 'karate':
      drawDojo(g, groundY);
      break;
    case 'capoeira':
      drawRoda(g, groundY);
      break;
    case 'kung_fu':
      drawCourtyard(g, groundY);
      break;
  }
}

function line(g: Ink, x1: number, y1: number, x2: number, y2: number, color: number, width: number, alpha = 1): void {
  SketchGraphics.sketchLine(g, x1, y1, x2, y2, color, width, x1 * 0.37 + y1 * 0.71 + x2 * 0.13, alpha, false);
}

/** A wall of plain paper, which hides the page's own background. */
function drawWall(g: Ink, groundY: number, height: number): void {
  g.fillStyle(PAPER, 1);
  g.fillRect(LEFT, groundY - height, WIDTH, height);
  SketchGraphics.sketchRect(g, LEFT, groundY - height, WIDTH, height, INK, 2.6, 41);
}

function drawMats(g: Ink, groundY: number, matWidth: number, colorAt: (i: number) => number): void {
  g.fillStyle(PAPER, 1);
  g.fillRect(LEFT, groundY, WIDTH, FLOOR_HEIGHT);
  const count = Math.round(WIDTH / matWidth);
  for (let i = 0; i < count; i++) {
    const x = LEFT + (i * WIDTH) / count;
    g.fillStyle(colorAt(i), 0.2);
    g.fillRect(x, groundY, WIDTH / count, FLOOR_HEIGHT);
    line(g, x, groundY, x - 8, groundY + FLOOR_HEIGHT, INK, 1.5, 0.5);
  }
  SketchGraphics.sketchLine(g, LEFT, groundY, RIGHT, groundY, INK, 3.4, 3);
  SketchGraphics.sketchLine(g, LEFT, groundY + FLOOR_HEIGHT, RIGHT, groundY + FLOOR_HEIGHT, INK, 2.4, 11);
}

/** Taekwondo: bright mats, belts hung along the wall, and kicking paddles. */
function drawDojang(g: Ink, groundY: number): void {
  drawWall(g, groundY, 230);
  drawMats(g, groundY, 88, (i) => (i < 2 || i > 7 ? RED : BLUE));
  line(g, LEFT, groundY - 60, RIGHT, groundY - 60, PENCIL, 1.6, 0.6);
  // Belts on a rail, from the first rank to the last
  const rail = groundY - 196;
  line(g, -230, rail, 230, rail, INK, 3);
  [PENCIL, 0xca8a04, GREEN, BLUE, AMBER, INK].forEach((color, i) => {
    const x = -190 + i * 76;
    line(g, x - 7, rail, x - 10, rail + 74, color, 5, 0.75);
    line(g, x + 7, rail, x + 11, rail + 66, color, 5, 0.75);
    SketchGraphics.sketchCircle(g, x, rail + 4, 7, color, 3, i + 5, 0.8);
  });
  for (const x of [-340, 340]) {
    SketchGraphics.sketchCircle(g, x, groundY - 150, 24, RED, 3, x);
    SketchGraphics.sketchCircle(g, x, groundY - 150, 12, BLUE, 2.4, x + 2);
    line(g, x, groundY - 126, x, groundY - 84, INK, 5);
  }
}

/** Karate: straw mats in front of paper screens. */
function drawDojo(g: Ink, groundY: number): void {
  drawWall(g, groundY, 232);
  drawMats(g, groundY, 146, () => 0xa3a13b);
  const top = groundY - 200;
  for (let i = 0; i < 6; i++) {
    const x = LEFT + 14 + i * 144;
    if (i === 2 || i === 3) {
      continue;
    }
    SketchGraphics.sketchRect(g, x, top, 132, 200, INK, 2.6, i * 9 + 1);
    for (let column = 1; column < 4; column++) {
      line(g, x + column * 33, top, x + column * 33, groundY - 46, PENCIL, 1.3, 0.7);
    }
    for (let row = 1; row < 5; row++) {
      line(g, x, top + row * 31, x + 132, top + row * 31, PENCIL, 1.3, 0.7);
    }
  }
  // A scroll with a sun in the gap between the screens
  SketchGraphics.sketchRect(g, -52, groundY - 205, 104, 128, INK, 2.4, 77);
  line(g, -62, groundY - 205, 62, groundY - 205, INK, 5);
  line(g, -62, groundY - 77, 62, groundY - 77, INK, 5);
  g.fillStyle(RED, 0.75);
  g.fillCircle(0, groundY - 143, 27);
  SketchGraphics.sketchCircle(g, 0, groundY - 143, 28, RED, 2.4, 78);
  line(g, -118, groundY - 30, 118, groundY - 30, INK, 2.2, 0.6);
}

/** Capoeira: a ring of people clapping around the players, with a berimbau and a drum. */
function drawRoda(g: Ink, groundY: number): void {
  g.fillStyle(PAPER, 1);
  g.fillRect(LEFT, groundY, WIDTH, FLOOR_HEIGHT);
  SketchGraphics.sketchLine(g, LEFT, groundY, RIGHT, groundY, INK, 3.2, 3);
  for (let i = 0; i < 60; i++) {
    const x = LEFT + SketchGraphics.hashUnit(i, 1) * WIDTH;
    const y = groundY + 8 + SketchGraphics.hashUnit(i, 2) * (FLOOR_HEIGHT - 12);
    line(g, x, y, x + 9, y + 1, AMBER, 1.6, 0.45);
  }
  const inks = [BLUE, RED, GREEN, AMBER, 0x7e22ce];
  for (let i = 0; i < 11; i++) {
    const x = -375 + i * 75;
    const isPlaying = i === 5;
    drawOnlooker(g, x, groundY - 8, inks[i % inks.length], i, isPlaying);
  }
  // The berimbau: a bent bow with a gourd
  SketchGraphics.sketchPolyline(
    g,
    [{ x: 20, y: groundY - 20 }, { x: 38, y: groundY - 70 }, { x: 40, y: groundY - 120 }, { x: 26, y: groundY - 172 }],
    AMBER, 4, 90, 1, false, false,
  );
  line(g, 20, groundY - 20, 26, groundY - 172, INK, 1.2);
  SketchGraphics.sketchCircle(g, 30, groundY - 52, 11, AMBER, 3, 91);
  for (const x of [-38, 76]) {
    g.fillStyle(PAPER, 1);
    g.fillRect(x - 13, groundY - 62, 26, 56);
    SketchGraphics.sketchRect(g, x - 13, groundY - 62, 26, 56, AMBER, 3, x);
    line(g, x - 13, groundY - 46, x + 13, groundY - 20, INK, 1.4);
    line(g, x + 13, groundY - 46, x - 13, groundY - 20, INK, 1.4);
  }
}

function drawOnlooker(g: Ink, x: number, feetY: number, color: number, seed: number, isPlaying: boolean): void {
  const alpha = 0.5;
  const lean = SketchGraphics.jitter(seed, 3, 4);
  const top = feetY - 118 + SketchGraphics.jitter(seed, 5, 7);
  const draw = (x1: number, y1: number, x2: number, y2: number): void => line(g, x1, y1, x2, y2, color, 4, alpha);
  SketchGraphics.sketchCircle(g, x + lean, top, 12, color, 3.4, seed, alpha);
  draw(x + lean, top + 12, x, feetY - 50);
  draw(x, feetY - 50, x - 11, feetY);
  draw(x, feetY - 50, x + 11, feetY);
  // Clapping hands meet in front of the chest
  const handY = isPlaying ? top + 34 : top + 22;
  draw(x + lean, top + 24, x - 15, top + 42);
  draw(x - 15, top + 42, x - 2, handY);
  draw(x + lean, top + 24, x + 16, top + 42);
  draw(x + 16, top + 42, isPlaying ? x + 28 : x + 2, handY);
}

/** Kung fu: a temple courtyard with lanterns and wooden dummies. */
function drawCourtyard(g: Ink, groundY: number): void {
  drawWall(g, groundY, 176);
  drawMats(g, groundY, 110, () => PENCIL);
  // A tiled roof with turned-up corners
  const eaves = groundY - 176;
  g.fillStyle(PAPER, 1);
  g.fillTriangle(LEFT - 34, eaves, RIGHT + 34, eaves, 0, eaves - 96);
  g.fillRect(LEFT + 40, eaves - 62, WIDTH - 80, 62);
  const roof = [
    { x: LEFT - 48, y: eaves - 26 }, { x: LEFT + 6, y: eaves }, { x: RIGHT - 6, y: eaves }, { x: RIGHT + 48, y: eaves - 26 },
    { x: RIGHT - 50, y: eaves - 62 }, { x: LEFT + 50, y: eaves - 62 },
  ];
  SketchGraphics.sketchPolyline(g, roof, GREEN, 4, 60, 1, true, false);
  for (let x = LEFT + 30; x < RIGHT - 20; x += 27) {
    line(g, x * 0.92, eaves - 60, x, eaves - 3, GREEN, 1.8, 0.55);
  }
  for (const x of [LEFT + 24, -140, 140, RIGHT - 24]) {
    g.fillStyle(RED, 0.22);
    g.fillRect(x - 9, eaves, 18, 176);
    line(g, x - 9, eaves, x - 9, groundY, RED, 3);
    line(g, x + 9, eaves, x + 9, groundY, RED, 3);
  }
  // The round moon gate
  SketchGraphics.sketchCircle(g, 0, groundY - 76, 72, INK, 3.4, 61);
  SketchGraphics.sketchCircle(g, 0, groundY - 76, 80, INK, 2, 62, 0.6);
  for (const x of [-218, 218]) {
    line(g, x, eaves, x, eaves + 24, INK, 2);
    g.fillStyle(RED, 0.5);
    g.fillEllipse(x, eaves + 44, 40, 40);
    SketchGraphics.sketchCircle(g, x, eaves + 44, 20, RED, 2.6, x);
    line(g, x, eaves + 64, x, eaves + 82, AMBER, 3);
  }
  for (const x of [-318, 318]) {
    line(g, x, groundY, x, groundY - 138, AMBER, 15, 0.7);
    for (const [height, side] of [[112, -1], [98, 1], [70, -1]] as const) {
      line(g, x, groundY - height, x + side * 34, groundY - height - 5, AMBER, 6, 0.9);
    }
    line(g, x, groundY - 44, x - 24, groundY - 22, AMBER, 6, 0.9);
  }
}
