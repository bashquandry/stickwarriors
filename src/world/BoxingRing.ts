import type Phaser from 'phaser';
import { SketchGraphics } from '../rendering/SketchGraphics';

/** Distance from the middle of the ring to where fighters can't back up any further. */
export const RING_HALF_WIDTH = 400;

const POST_X = RING_HALF_WIDTH - 6;
const POST_HEIGHT = 128;
const ROPE_HEIGHTS = [44, 76, 108] as const;
const APRON_HEIGHT = 40;
const PAPER = 0xf6f2e7;
const INK = 0x1f2937;
const RED = 0xb91c1c;
const BLUE = 0x1d4ed8;

/** The ring drawn behind the boxers: a raised floor, two corner posts and three ropes. */
export class BoxingRing {
  /** The scene removes the drawing when it ends. */
  public constructor(scene: Phaser.Scene, groundY: number) {
    const g = scene.add.graphics();
    // In front of the page's own ground, and behind the fighters
    g.setDepth(12);
    this.drawApron(g, groundY);
    this.drawRopes(g, groundY);
    this.drawPost(g, -POST_X, groundY, BLUE, 40);
    this.drawPost(g, POST_X, groundY, RED, 60);
  }

  private drawApron(g: Phaser.GameObjects.Graphics, groundY: number): void {
    const left = -POST_X - 34;
    const right = POST_X + 34;
    g.fillStyle(PAPER, 1);
    g.fillRect(left, groundY, right - left, APRON_HEIGHT);
    SketchGraphics.sketchLine(g, left, groundY, right, groundY, INK, 3.4, 3);
    SketchGraphics.sketchLine(g, left, groundY + 9, right, groundY + 9, INK, 1.6, 5, 0.7);
    SketchGraphics.sketchLine(g, left, groundY, left, groundY + APRON_HEIGHT, INK, 2.6, 7);
    SketchGraphics.sketchLine(g, right, groundY, right, groundY + APRON_HEIGHT, INK, 2.6, 9);
    SketchGraphics.sketchLine(g, left, groundY + APRON_HEIGHT, right, groundY + APRON_HEIGHT, INK, 2.4, 11);
    // Pen strokes for the cloth hanging off the edge
    for (let x = left + 14, i = 0; x < right - 8; x += 22, i++) {
      SketchGraphics.sketchLine(
        g, x, groundY + 13, x - 7, groundY + APRON_HEIGHT - 4, INK, 1.2, 100 + i * 3, 0.32, false,
      );
    }
  }

  private drawRopes(g: Phaser.GameObjects.Graphics, groundY: number): void {
    for (const [i, height] of ROPE_HEIGHTS.entries()) {
      const y = groundY - height;
      const color = i === 1 ? INK : RED;
      // A slight sag in the middle, drawn as a few straight pulls of the pen
      const points = Array.from({ length: 9 }, (_, step) => {
        const across = step / 4 - 1;
        return { x: across * POST_X, y: y + (1 - across * across) * 5 };
      });
      SketchGraphics.sketchPolyline(g, points, color, 2.8, 20 + i * 7, 0.6, false, false);
    }
    // Ties that hold the ropes the same distance apart
    for (const x of [-POST_X / 3, POST_X / 3]) {
      const top = groundY - ROPE_HEIGHTS[2] + 4;
      SketchGraphics.sketchLine(g, x, top, x, groundY - ROPE_HEIGHTS[0] + 4, INK, 1.8, 90 + x, 0.5, false);
    }
  }

  private drawPost(
    g: Phaser.GameObjects.Graphics,
    x: number,
    groundY: number,
    padColor: number,
    seed: number,
  ): void {
    const top = groundY - POST_HEIGHT;
    g.fillStyle(PAPER, 1);
    g.fillRect(x - 8, top, 16, POST_HEIGHT);
    SketchGraphics.sketchLine(g, x - 8, groundY, x - 8, top, INK, 2.6, seed);
    SketchGraphics.sketchLine(g, x + 8, groundY, x + 8, top, INK, 2.6, seed + 1);
    SketchGraphics.sketchLine(g, x - 11, top, x + 11, top, INK, 3, seed + 2);
    // The corner pad over the ropes
    const padTop = groundY - ROPE_HEIGHTS[2] - 8;
    const padHeight = ROPE_HEIGHTS[2] - ROPE_HEIGHTS[0] + 16;
    g.fillRect(x - 13, padTop, 26, padHeight);
    g.fillStyle(padColor, 0.3);
    g.fillRect(x - 13, padTop, 26, padHeight);
    for (const side of [-13, 13]) {
      SketchGraphics.sketchLine(g, x + side, padTop, x + side, padTop + padHeight, padColor, 2.4, seed + 5 + side);
    }
    SketchGraphics.sketchLine(g, x - 13, padTop, x + 13, padTop, padColor, 2.4, seed + 30);
    SketchGraphics.sketchLine(g, x - 13, padTop + padHeight, x + 13, padTop + padHeight, padColor, 2.4, seed + 31);
  }
}
