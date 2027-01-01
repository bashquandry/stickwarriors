import type Phaser from 'phaser';
import { SketchGraphics } from '../rendering/SketchGraphics';
import type { StageConfig } from '../types';

export const PAPER = 0xf6f2e7;
export const WHITE = 0xfdfbf4;
export const INK = 0x1f2937;
export const PENCIL = 0x6b7280;
export const RED = 0xb91c1c;
export const BLUE = 0x1d4ed8;
export const AMBER = 0xb45309;
export const GREEN = 0x047857;
export const PURPLE = 0x7e22ce;
export const YELLOW = 0xf7d36b;
export const WOOD = 0xe6d1a4;
export const METAL = 0xdfe3e6;
export const GLASS = 0xbfd9ee;
export const BOARD_GREEN = 0x8fb3a0;

/** In front of the page's own background, and behind everything that moves. */
const DEPTH = 8;
export const CEILING = 352;
export const FLOOR_DEPTH = 22;
/** How far the page goes on past the ends and above the ceiling, for when the camera zooms out. */
export const BEYOND = 1600;
/** Paper laid over the finished drawing, so the fighters in front stand out. */
const FADE = 0.4;

type Drawing = Phaser.GameObjects.Graphics | Phaser.GameObjects.Text;

/** Draws one place. Distances up from the floor are positive, so a pen can be read like a plan. */
export class Pen {
  public readonly g: Phaser.GameObjects.Graphics;
  public readonly left: number;
  public readonly right: number;

  private readonly scene: Phaser.Scene;
  private readonly groundY: number;

  public constructor(scene: Phaser.Scene, stage: StageConfig) {
    this.scene = scene;
    this.groundY = stage.groundY;
    this.left = stage.worldLeft;
    this.right = stage.worldRight;
    this.g = scene.add.graphics().setDepth(DEPTH);
  }

  public toY(up: number): number {
    return this.groundY - up;
  }

  public line(x1: number, up1: number, x2: number, up2: number, color = INK, width = 2, alpha = 0.85, g = this.g): void {
    const seed = x1 * 0.37 + up1 * 0.71 + x2 * 0.13;
    SketchGraphics.sketchLine(g, x1, this.groundY - up1, x2, this.groundY - up2, color, width, seed, alpha, false);
  }

  /** @param up The bottom edge. */
  public box(x: number, up: number, width: number, height: number, fill: number | null, color = INK, thickness = 2, alpha = 0.85): void {
    const y = this.groundY - up - height;
    if (fill !== null) {
      this.g.fillStyle(fill, 1);
      this.g.fillRect(x, y, width, height);
    }
    SketchGraphics.sketchRect(this.g, x, y, width, height, color, thickness, x * 0.31 + up, alpha, false);
  }

  /** A filled area with no outline. */
  public wash(x: number, up: number, width: number, height: number, color: number, alpha = 1): void {
    this.g.fillStyle(color, alpha);
    this.g.fillRect(x, this.groundY - up - height, width, height);
  }

  public circle(x: number, up: number, radius: number, fill: number | null, color = INK, thickness = 2, alpha = 0.85): void {
    if (fill !== null) {
      this.g.fillStyle(fill, 1);
      this.g.fillCircle(x, this.groundY - up, radius);
    }
    SketchGraphics.sketchCircle(this.g, x, this.groundY - up, radius, color, thickness, x + up, alpha);
  }

  public shape(points: readonly (readonly [number, number])[], fill: number, color = INK, thickness = 2, g = this.g): void {
    const at = points.map(([x, up]) => ({ x, y: this.groundY - up }));
    g.fillStyle(fill, 1);
    g.fillPoints(at, true);
    SketchGraphics.sketchPolyline(g, at, color, thickness, points[0][0], 0.85, true, false);
  }

  public text(x: number, up: number, words: string, size: number, color: string, angle = 0): Phaser.GameObjects.Text {
    return this.scene.add
      .text(x, this.groundY - up, words, {
        fontFamily: '"Patrick Hand", "Architects Daughter", cursive, sans-serif',
        fontSize: `${size}px`,
        color,
        align: 'center',
      })
      .setOrigin(0.5)
      .setAngle(angle)
      .setResolution(2)
      .setDepth(DEPTH + 0.1);
  }

  /** A room: back wall, ceiling, skirting board, floor and a wall at each end. */
  public room(floorColor: number, floorAlpha: number, tile: number): void {
    const { left, right } = this;
    const width = right - left;
    this.wash(left - BEYOND, 0, width + BEYOND * 2, CEILING + BEYOND, PAPER);
    // Solid wall past each end, and above the ceiling
    this.wash(left - BEYOND, 0, BEYOND, CEILING + BEYOND, PENCIL, 0.14);
    this.wash(right, 0, BEYOND, CEILING + BEYOND, PENCIL, 0.14);
    this.wash(left, CEILING, width, BEYOND, PENCIL, 0.14);
    this.line(left, 0, left, CEILING, INK, 3.4, 0.95);
    this.line(right, 0, right, CEILING, INK, 3.4, 0.95);
    this.line(left, CEILING, right, CEILING, INK, 3, 0.95);
    this.line(left, 9, right, 9, PENCIL, 1.6, 0.7);
    this.wash(left, -FLOOR_DEPTH, width, FLOOR_DEPTH, floorColor, floorAlpha);
    for (let x = left + tile; x < right; x += tile) {
      this.line(x + 5, -3, x - 6, -FLOOR_DEPTH, INK, 1.2, 0.35);
    }
    for (let x = left + 180; x < right; x += 360) {
      this.box(x - 62, CEILING - 11, 124, 10, 0xfff4c2, PENCIL, 1.6);
    }
  }

  public clock(x: number, up: number): void {
    this.circle(x, up, 21, WHITE, INK, 2.4);
    for (let i = 0; i < 12; i += 3) {
      const angle = (i * Math.PI) / 6;
      this.line(x + Math.cos(angle) * 14, up + Math.sin(angle) * 14, x + Math.cos(angle) * 18, up + Math.sin(angle) * 18, INK, 1.6);
    }
    this.line(x, up, x + 10, up + 1, INK, 2.4);
    this.line(x, up, x - 2, up + 15, INK, 1.7);
  }

  /** A door with a small window, hung between two edges. */
  public door(x: number, fill: number, sign: string): void {
    this.box(x - 46, 0, 92, 206, WHITE, INK, 2.4);
    this.box(x - 39, 0, 78, 198, fill, INK, 2);
    this.box(x - 12, 112, 38, 62, GLASS, INK, 1.8);
    this.line(x - 6, 124, x + 14, 166, WHITE, 3, 0.8);
    this.circle(x - 28, 92, 4.5, METAL, INK, 1.8);
    this.box(x - 24, 214, 48, 24, WHITE, INK, 1.8);
    this.text(x, 226, sign, 18, '#1f2937');
  }

  /** Call once everything is drawn. */
  public fade(): void {
    const { left, right, groundY } = this;
    const top = CEILING + BEYOND;
    this.scene.add
      .graphics()
      .setDepth(DEPTH + 0.5)
      .fillStyle(PAPER, FADE)
      .fillRect(left - BEYOND, groundY - top, right - left + BEYOND * 2, top);
  }

  public makeGraphics(): Phaser.GameObjects.Graphics {
    return this.scene.add.graphics().setDepth(DEPTH + 0.2);
  }

  /** Swaps between drawings for as long as the scene runs. */
  public animate(
    frames: readonly (Drawing | readonly Drawing[])[],
    everyMs: number,
  ): void {
    let shown = 0;
    const show = (): void => frames.forEach((frame, i) => [frame].flat().forEach((drawing) => drawing.setVisible(i === shown)));
    show();
    this.scene.time.addEvent({
      delay: everyMs,
      loop: true,
      callback: () => {
        shown = (shown + 1) % frames.length;
        show();
      },
    });
  }

  /**
   * Someone watching, as tall as the fighters unless `scale` says otherwise. Draw each pose into
   * its own graphics to animate them.
   */
  public person(g: Phaser.GameObjects.Graphics, x: number, up: number, color: number, pose: Pose, scale = 1): void {
    const limb = (...points: readonly (readonly [number, number])[]): void => {
      for (let i = 1; i < points.length; i++) {
        const [x1, up1] = points[i - 1];
        const [x2, up2] = points[i];
        this.line(x + x1 * scale, up + up1 * scale, x + x2 * scale, up + up2 * scale, color, 3.2, 0.95, g);
      }
    };
    const isSitting = pose === 'sit' || pose === 'sit_point';
    const hip = isSitting ? 22 : 44;
    const neck = hip + 32;
    if (isSitting) {
      limb([0, hip], [22, hip + 3], [25, 0], [33, 0]);
      limb([0, hip], [17, hip - 3], [18, 0], [26, 0]);
    } else {
      limb([0, hip], [-8, 20], [-10, 0]);
      limb([0, hip], [7, 20], [9, 0]);
    }
    limb([0, hip], [0, neck]);
    switch (pose) {
      case 'watch':
        limb([0, neck - 4], [-11, neck - 20], [5, neck - 23]);
        limb([0, neck - 4], [11, neck - 20], [-5, neck - 21]);
        break;
      case 'film':
      case 'film_high': {
        const lift = pose === 'film' ? 0 : 7;
        limb([0, neck - 4], [13, neck - 9], [15, neck + 8 + lift]);
        limb([0, neck - 4], [-5, neck - 17], [10, neck + 4 + lift]);
        break;
      }
      case 'cash':
      case 'cash_high': {
        const lift = pose === 'cash' ? 0 : 9;
        limb([0, neck - 4], [14, neck], [19, neck + 20 + lift]);
        limb([0, neck - 4], [-13, neck - 14], [-20, neck + 2 - lift]);
        break;
      }
      case 'yell':
        limb([0, neck - 4], [-17, neck + 1], [-15, neck + 24]);
        limb([0, neck - 4], [15, neck - 8], [30, neck - 2]);
        break;
      case 'yell_wide':
        limb([0, neck - 4], [-18, neck - 9], [-30, neck + 5]);
        limb([0, neck - 4], [17, neck], [24, neck + 20]);
        break;
      case 'sit':
        limb([0, neck - 4], [6, neck - 19], [18, hip + 7]);
        break;
      case 'sit_point':
        limb([0, neck - 4], [13, neck - 6], [29, neck + 1]);
        limb([0, neck - 4], [6, neck - 19], [18, hip + 7]);
        break;
    }
    const headX = x;
    const headUp = up + (neck + 11) * scale;
    const y = this.toY(headUp);
    const radius = 11 * scale;
    g.fillStyle(WHITE, 1);
    g.fillCircle(headX, y, radius);
    SketchGraphics.sketchCircle(g, headX, y, radius, color, 2.8, x, 0.95);
    g.fillStyle(color, 1);
    g.fillCircle(headX - 3 * scale, y - scale, 1.5 * scale);
    g.fillCircle(headX + 5 * scale, y - scale, 1.5 * scale);
    if (pose === 'cash' || pose === 'cash_high') {
      // A fan of bills
      const handUp = up + (neck + (pose === 'cash' ? 20 : 29)) * scale;
      for (const lean of [-8, 0, 8]) {
        const tip = x + (19 + lean) * scale;
        drawBill(g, x + 19 * scale, this.toY(handUp), tip, this.toY(handUp + 17 * scale), scale);
      }
    }
    if (pose === 'yell' || pose === 'yell_wide' || pose === 'cash_high') {
      g.fillEllipse(headX + scale, y + 5 * scale, 7 * scale, 6 * scale);
    }
    if (pose === 'film' || pose === 'film_high') {
      // The phone, and its light
      const phoneUp = up + (neck + (pose === 'film' ? 15 : 22)) * scale;
      g.fillStyle(INK, 1);
      g.fillRect(x + 9 * scale, this.toY(phoneUp + 6), 9 * scale, 15 * scale);
      g.fillStyle(pose === 'film' ? RED : 0xfff4c2, 1);
      g.fillCircle(x + 13.5 * scale, this.toY(phoneUp), 2.4 * scale);
    }
  }
}

/** One banknote held at its foot. */
function drawBill(g: Phaser.GameObjects.Graphics, x: number, y: number, tipX: number, tipY: number, scale: number): void {
  g.lineStyle(8 * scale, GREEN, 1).lineBetween(x, y, tipX, tipY);
  g.lineStyle(5 * scale, 0xbfe3c6, 1).lineBetween(x, y - 1.5, tipX, tipY + 1.5);
}

export type Pose = 'watch' | 'cash' | 'cash_high' | 'film' | 'film_high' | 'yell' | 'yell_wide' | 'sit' | 'sit_point';
