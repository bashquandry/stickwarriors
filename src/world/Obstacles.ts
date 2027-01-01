import type Phaser from 'phaser';
import type { CarLook } from '../data/places';
import { SketchGraphics } from '../rendering/SketchGraphics';
import type { Obstacles, Prop, PropHit } from '../sim/Obstacles';
import type { StageConfig } from '../types';

interface InkSplinter {
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  vAngle: number;
  halfLen: number;
  thickness: number;
  color: number;
  bornAtMs: number;
  durationMs: number;
  salt: number;
}

const SHUDDER_MS = 150;

// Notebook ink & warm wood-wash palette matching NotebookStage
const COLOR_MAIN_INK = 0x182030;
const COLOR_BLUE_PEN = 0x1d3f7a;
const COLOR_RED_PEN = 0xc63636;
const COLOR_GRAPHITE = 0x525a66;
const COLOR_BENCH_WOOD = 0xead9b5;
const COLOR_CRATE_WOOD = 0xe6d1a4;
const COLOR_CRATE_TRIM = 0xd7be8a;
const COLOR_METAL = 0xdfe3e6;
const COLOR_PAPER_SHADOW = 0xd8cfc0;
const COLOR_GLASS = 0xcfe2f0;
const COLOR_RUBBER = 0x6b7280;
const COLOR_BRICK = 0xdfae98;
const COLOR_BARREL = 0xf2b27c;
const CAR_PAINT: Readonly<Record<CarLook, number>> = { blue: 0xa9c3e6, taxi: 0xf7d36b, junk: 0xd3b9a0, flames: 0xd9534f, bolt: 0xa78bdb };
/** The glow under a show car. Only those have one. */
const CAR_GLOW: Readonly<Partial<Record<CarLook, number>>> = { flames: 0xf59e0b, bolt: 0x22d3ee };
/** How far each dent pushes a part of a car down. */
const DENT_PX = 3.6;

/** Draws the things on a stage that fighters can stand on and break, and the splinters that fly. */
export class ObstacleField {
  private readonly config: StageConfig;
  private readonly state: Obstacles;
  private readonly graphics: Phaser.GameObjects.Graphics;

  private currentTimeMs: number;
  private splinters: InkSplinter[];
  private splinterSalt: number;

  private wasShuddering: boolean;
  private dirty: boolean;
  private destroyed: boolean;

  public constructor(scene: Phaser.Scene, config: StageConfig, state: Obstacles) {
    this.state = state;
    this.config = {
      worldLeft: config.worldLeft,
      worldRight: config.worldRight,
      groundY: config.groundY,
    };

    this.graphics = scene.add.graphics();
    this.graphics.setScrollFactor(1.0, 1.0);
    this.graphics.setDepth(15);

    this.currentTimeMs = 0;
    this.splinters = [];
    this.splinterSalt = 1;

    this.wasShuddering = false;
    this.dirty = true;
    this.destroyed = false;

    this.update(0);
  }

  /**
   * Updates splinter animations and redraws structures only when state changes
   * (or while hit-shudder / splinter bursts are active), with static non-boiling seeds.
   */
  public update(timeMs: number): void {
    if (this.destroyed) {
      return;
    }

    const prevTime = this.currentTimeMs;
    this.currentTimeMs = timeMs;

    const dtSec = timeMs > prevTime ? Math.min(0.05, (timeMs - prevTime) / 1000) : 0;
    let activeSplinters = false;

    if (this.splinters.length > 0) {
      for (let i = this.splinters.length - 1; i >= 0; i--) {
        const sp = this.splinters[i];
        if (timeMs - sp.bornAtMs >= sp.durationMs) {
          this.splinters.splice(i, 1);
          this.dirty = true;
          continue;
        }
        sp.x += sp.vx * dtSec;
        sp.y += sp.vy * dtSec;
        sp.vy += 680 * dtSec;
        sp.angle += sp.vAngle * dtSec;

        if (sp.y > this.config.groundY - 2) {
          sp.y = this.config.groundY - 2;
          sp.vy *= -0.28;
          sp.vx *= 0.68;
          sp.vAngle *= 0.5;
        }
        activeSplinters = true;
      }
    }

    const shudderActive = this.state.props.some(
      ({ hp, lastHitMs }) => hp > 0 && lastHitMs >= 0 && timeMs - lastHitMs < SHUDDER_MS,
    );

    if (this.wasShuddering && !shudderActive) {
      this.dirty = true;
    }
    this.wasShuddering = shudderActive;

    if (!this.dirty && !activeSplinters && !shudderActive) {
      return;
    }

    this.dirty = false;
    this.render(timeMs);
  }

  /** Throws splinters where a strike landed, or across all of it when it breaks. */
  public showHit({ prop, x, y, pushDir, isBroken }: PropHit): void {
    this.dirty = true;
    if (isBroken) {
      this.spawnSplinters(prop.x, this.config.groundY - prop.height * 0.5, 15, pushDir, true);
    } else {
      this.spawnSplinters(x, y, 4, pushDir, false);
    }
  }

  /**
   * Redraws everything mended and clears transient splinters.
   */
  public reset(): void {
    this.splinters = [];
    this.wasShuddering = false;
    this.dirty = true;
    if (!this.destroyed) {
      this.render(this.currentTimeMs);
      this.dirty = false;
    }
  }

  /**
   * Destroys the Phaser Graphics layer owned by ObstacleField.
   */
  public destroy(): void {
    if (this.destroyed) {
      return;
    }
    this.destroyed = true;
    this.splinters = [];
    this.graphics.destroy();
  }

  private spawnSplinters(
    originX: number,
    originY: number,
    count: number,
    pushDir: 1 | -1,
    fullBreak: boolean,
  ): void {
    for (let i = 0; i < count; i++) {
      const salt = this.splinterSalt++;
      const spreadAngle = -Math.PI * (0.15 + SketchGraphics.hashUnit(salt, 1.7) * 0.7);
      const baseSpeed = fullBreak
        ? 145 + SketchGraphics.hashUnit(salt, 3.3) * 230
        : 85 + SketchGraphics.hashUnit(salt, 3.3) * 120;
      const vx = Math.cos(spreadAngle) * baseSpeed + pushDir * (fullBreak ? 95 : 55);
      const vy = Math.sin(spreadAngle) * baseSpeed - (fullBreak ? 65 : 30);

      this.splinters.push({
        x: originX + SketchGraphics.jitter(salt, 5.1, fullBreak ? 22 : 8),
        y: originY + SketchGraphics.jitter(salt, 7.9, fullBreak ? 22 : 8),
        vx,
        vy,
        angle: SketchGraphics.hashUnit(salt, 11.3) * Math.PI,
        vAngle: SketchGraphics.jitter(salt, 13.7, 11),
        halfLen: fullBreak
          ? 8 + SketchGraphics.hashUnit(salt, 17.1) * 13
          : 5 + SketchGraphics.hashUnit(salt, 17.1) * 6,
        thickness: fullBreak && i % 3 === 0 ? 2.6 : 1.7,
        color: i % 4 === 0 ? COLOR_RED_PEN : i % 3 === 0 ? COLOR_BLUE_PEN : COLOR_MAIN_INK,
        bornAtMs: this.currentTimeMs,
        durationMs: fullBreak
          ? 460 + SketchGraphics.hashUnit(salt, 19.9) * 260
          : 260 + SketchGraphics.hashUnit(salt, 19.9) * 140,
        salt,
      });
    }
  }

  private render(timeMs: number): void {
    const g = this.graphics;
    g.clear();

    for (const prop of this.state.props) {
      const shake = this.shudderX(prop, timeMs);
      switch (prop.kind) {
        case 'bench':
          this.drawBench(g, prop, 31);
          break;
        case 'crate':
          if (prop.hp > 0) {
            this.drawCrate(g, prop, 137, shake);
          } else {
            this.drawRemnants(g, prop, 193);
          }
          break;
        case 'bin':
          this.drawBin(g, prop, shake);
          break;
        case 'desk':
          this.drawDesk(g, prop, shake);
          break;
        case 'table':
          this.drawTable(g, prop, shake);
          break;
        case 'barrel':
          this.drawBarrel(g, prop, shake);
          break;
        case 'tires':
          this.drawTires(g, prop);
          break;
        case 'bricks':
          this.drawBricks(g, prop);
          break;
        case 'ac_unit':
          this.drawAirConditioner(g, prop);
          break;
        case 'car':
          this.drawCar(g, prop, shake);
          break;
        case 'sports_car':
          this.drawSportsCar(g, prop, shake);
          break;
      }
    }

    if (this.splinters.length > 0) {
      this.drawSplinters(g, timeMs);
    }
  }

  private shudderX({ lastHitMs }: Prop, timeMs: number): number {
    const sinceHit = timeMs - lastHitMs;
    return lastHitMs >= 0 && sinceHit >= 0 && sinceHit < SHUDDER_MS
      ? Math.sin(sinceHit * 0.14) * 4.5 * (1 - sinceHit / SHUDDER_MS)
      : 0;
  }

  /** A metal trash can. It dents as it takes hits, and ends up flat on its side. */
  private drawBin(g: Phaser.GameObjects.Graphics, prop: Prop, shake: number): void {
    const { groundY } = this.config;
    const { width, height } = prop;
    const x = prop.x + shake;
    if (prop.hp <= 0) {
      g.fillStyle(COLOR_METAL, 1);
      g.fillRect(x - 36, groundY - 17, 60, 17);
      SketchGraphics.sketchRect(g, x - 36, groundY - 17, 60, 17, COLOR_MAIN_INK, 2, 61, 0.8, false);
      for (const [dx, r] of [[36, 5], [46, 4], [-46, 5]]) {
        SketchGraphics.sketchCircle(g, x + dx, groundY - r, r, COLOR_GRAPHITE, 1.5, dx, 0.8);
      }
      return;
    }
    const top = groundY - height;
    const half = width / 2;
    const damage = 1 - prop.hp / (prop.maxHp ?? 1);
    const dent = damage * 11;
    const outline = [
      { x: x - half, y: top + 10 },
      { x: x + half, y: top + 10 },
      { x: x + half - dent, y: top + height * 0.5 },
      { x: x + half - 6, y: groundY },
      { x: x - half + 6, y: groundY },
      { x: x - half + dent * 0.6, y: top + height * 0.6 },
    ];
    g.fillStyle(COLOR_PAPER_SHADOW, 0.5);
    g.fillEllipse(x, groundY + 2, width * 1.1, 9);
    g.fillStyle(COLOR_METAL, 1);
    g.fillPoints(outline, true);
    SketchGraphics.sketchPolyline(g, outline, COLOR_MAIN_INK, 2.3, 51, 0.92, true, false);
    for (const offset of [-0.25, 0, 0.25]) {
      SketchGraphics.sketchLine(
        g, x + width * offset, top + 15, x + width * offset * 0.8, groundY - 5, COLOR_GRAPHITE, 1.4, 53 + offset * 8, 0.6, false,
      );
    }
    // The lid, knocked askew by the first hit
    const tilt = damage * 9;
    SketchGraphics.sketchLine(g, x - half - 4, top + 9 - tilt, x + half + 4, top + 9 + tilt * 0.3, COLOR_MAIN_INK, 4, 57, 0.95, false);
    SketchGraphics.sketchArc(g, x, top + 8 - tilt * 0.4, 8, Math.PI, Math.PI * 2, COLOR_MAIN_INK, 2, 59, 0.9);
  }

  /** A school desk, or what is left of it. */
  private drawDesk(g: Phaser.GameObjects.Graphics, prop: Prop, shake: number): void {
    const { groundY } = this.config;
    const x = prop.x + shake;
    const line = (x1: number, y1: number, x2: number, y2: number, color: number, width: number): void =>
      SketchGraphics.sketchLine(g, x1, y1, x2, y2, color, width, prop.x + x1 * 0.3 + y2 * 0.7, 0.92, false);
    if (prop.hp <= 0) {
      // Both halves of the top in a V, with the legs beside them
      line(x - 46, groundY - 15, x - 3, groundY - 2, COLOR_MAIN_INK, 5);
      line(x + 46, groundY - 18, x + 4, groundY - 2, COLOR_MAIN_INK, 5);
      line(x - 45, groundY - 15, x - 5, groundY - 3, COLOR_BENCH_WOOD, 2.4);
      line(x + 45, groundY - 18, x + 6, groundY - 3, COLOR_BENCH_WOOD, 2.4);
      line(x - 62, groundY - 2, x - 36, groundY - 5, COLOR_GRAPHITE, 2.4);
      line(x + 34, groundY - 4, x + 64, groundY - 2, COLOR_GRAPHITE, 2.4);
      return;
    }
    const top = groundY - prop.height;
    const left = x - prop.width / 2;
    g.fillStyle(COLOR_PAPER_SHADOW, 0.45);
    g.fillEllipse(x, groundY + 2, prop.width, 8);
    // Legs and the shelf for books
    line(left + 12, top + 9, left + 5, groundY, COLOR_MAIN_INK, 2.5);
    line(left + prop.width - 12, top + 9, left + prop.width - 5, groundY, COLOR_MAIN_INK, 2.5);
    line(left + 9, groundY - 16, left + prop.width - 9, groundY - 16, COLOR_GRAPHITE, 1.8);
    g.fillStyle(COLOR_CRATE_TRIM, 0.7);
    g.fillRect(left + 14, top + 9, prop.width - 28, 12);
    SketchGraphics.sketchRect(g, left + 14, top + 9, prop.width - 28, 12, COLOR_GRAPHITE, 1.4, 71, 0.8, false);
    g.fillStyle(COLOR_BENCH_WOOD, 1);
    g.fillRect(left, top, prop.width, 9);
    SketchGraphics.sketchRect(g, left, top, prop.width, 9, COLOR_MAIN_INK, 2.3, 73, 0.95, false);
    if (prop.hp < (prop.maxHp ?? 0)) {
      SketchGraphics.sketchPolyline(
        g,
        [{ x: x - 8, y: top }, { x: x + 3, y: top + 5 }, { x: x - 2, y: top + 11 }, { x: x + 7, y: top + 20 }],
        COLOR_RED_PEN, 2, 79, 0.9, false, false,
      );
    }
  }

  /** A small round table with two cups, or what is left of it. */
  private drawTable(g: Phaser.GameObjects.Graphics, prop: Prop, shake: number): void {
    const { groundY } = this.config;
    const x = prop.x + shake;
    const line = (x1: number, up1: number, x2: number, up2: number, color: number, width: number): void =>
      SketchGraphics.sketchLine(g, x + x1, groundY - up1, x + x2, groundY - up2, color, width, prop.x + x1 * 0.3 + up2, 0.92, false);
    if (prop.hp <= 0) {
      line(-44, 2, -6, 15, COLOR_MAIN_INK, 6);
      line(8, 3, 46, 9, COLOR_MAIN_INK, 6);
      line(-42, 3, -8, 15, COLOR_BENCH_WOOD, 3);
      line(10, 4, 44, 9, COLOR_BENCH_WOOD, 3);
      line(-14, 2, 20, 5, COLOR_GRAPHITE, 3.4);
      line(54, 2, 62, 2, COLOR_RED_PEN, 4);
      return;
    }
    g.fillStyle(COLOR_PAPER_SHADOW, 0.45);
    g.fillEllipse(x, groundY + 2, prop.width, 8);
    line(0, prop.height - 8, 0, 6, COLOR_MAIN_INK, 4);
    line(0, 8, -23, 0, COLOR_MAIN_INK, 2.8);
    line(0, 8, 23, 0, COLOR_MAIN_INK, 2.8);
    const top = groundY - prop.height;
    g.fillStyle(COLOR_CRATE_WOOD, 1);
    g.fillRect(x - prop.width / 2, top, prop.width, 8);
    SketchGraphics.sketchRect(g, x - prop.width / 2, top, prop.width, 8, COLOR_MAIN_INK, 2.3, 83, 0.95, false);
    for (const at of [-26, 15]) {
      g.fillStyle(0xfdfbf4, 1);
      g.fillRect(x + at, top - 12, 12, 12);
      SketchGraphics.sketchRect(g, x + at, top - 12, 12, 12, COLOR_GRAPHITE, 1.6, 85 + at, 0.85, false);
    }
    if (prop.hp < (prop.maxHp ?? 0)) {
      line(-5, prop.height, 5, prop.height - 9, COLOR_RED_PEN, 2.2);
    }
  }

  /** A steel drum, which ends up flat on its side. */
  private drawBarrel(g: Phaser.GameObjects.Graphics, prop: Prop, shake: number): void {
    const { groundY } = this.config;
    const x = prop.x + shake;
    if (prop.hp <= 0) {
      g.fillStyle(COLOR_BARREL, 1);
      g.fillRect(x - 38, groundY - 20, 70, 20);
      SketchGraphics.sketchRect(g, x - 38, groundY - 20, 70, 20, COLOR_MAIN_INK, 2.2, 91, 0.85, false);
      for (const at of [-14, 9]) {
        SketchGraphics.sketchLine(g, x + at, groundY - 20, x + at + 3, groundY, COLOR_MAIN_INK, 1.8, 93 + at, 0.7, false);
      }
      return;
    }
    const half = prop.width / 2;
    const top = groundY - prop.height;
    const dent = (1 - prop.hp / (prop.maxHp ?? 1)) * 10;
    const outline = [
      { x: x - half, y: top },
      { x: x + half, y: top },
      { x: x + half - dent, y: top + prop.height * 0.45 },
      { x: x + half, y: groundY },
      { x: x - half, y: groundY },
      { x: x - half + dent * 0.7, y: top + prop.height * 0.6 },
    ];
    g.fillStyle(COLOR_PAPER_SHADOW, 0.5);
    g.fillEllipse(x, groundY + 2, prop.width * 1.1, 9);
    g.fillStyle(COLOR_BARREL, 1);
    g.fillPoints(outline, true);
    SketchGraphics.sketchPolyline(g, outline, COLOR_MAIN_INK, 2.5, 95, 0.94, true, false);
    for (const share of [0.3, 0.68]) {
      const y = top + prop.height * share;
      SketchGraphics.sketchLine(g, x - half + dent * 0.5, y, x + half - dent * 0.7, y, COLOR_MAIN_INK, 2, 97 + share * 9, 0.8, false);
    }
  }

  private drawTires(g: Phaser.GameObjects.Graphics, prop: Prop): void {
    const { groundY } = this.config;
    g.fillStyle(COLOR_PAPER_SHADOW, 0.5);
    g.fillEllipse(prop.x, groundY + 2, prop.width * 1.1, 9);
    const high = prop.height / 3;
    for (let i = 0; i < 3; i++) {
      const left = prop.x - prop.width / 2 + [0, 4, 1][i];
      const y = groundY - high * (i + 1);
      g.fillStyle(COLOR_RUBBER, 1);
      g.fillRoundedRect(left, y, prop.width - 5, high - 1, 7);
      g.lineStyle(2.3, COLOR_MAIN_INK, 0.92);
      g.strokeRoundedRect(left, y, prop.width - 5, high - 1, 7);
      for (let at = 12; at < prop.width - 12; at += 12) {
        SketchGraphics.sketchLine(g, left + at, y + 4, left + at + 3, y + high - 5, COLOR_MAIN_INK, 1.6, at + i * 7, 0.6, false);
      }
    }
  }

  /** A pallet of bricks. */
  private drawBricks(g: Phaser.GameObjects.Graphics, prop: Prop): void {
    const { groundY } = this.config;
    const left = prop.x - prop.width / 2;
    const top = groundY - prop.height;
    g.fillStyle(COLOR_PAPER_SHADOW, 0.5);
    g.fillEllipse(prop.x, groundY + 2, prop.width * 1.04, 9);
    g.fillStyle(COLOR_CRATE_WOOD, 1);
    g.fillRect(left, groundY - 12, prop.width, 5);
    SketchGraphics.sketchRect(g, left, groundY - 12, prop.width, 5, COLOR_MAIN_INK, 1.8, 101, 0.9, false);
    for (const at of [4, prop.width / 2 - 8, prop.width - 20]) {
      g.fillRect(left + at, groundY - 7, 16, 7);
      SketchGraphics.sketchRect(g, left + at, groundY - 7, 16, 7, COLOR_MAIN_INK, 1.5, 103 + at, 0.85, false);
    }
    const rows = 3;
    const high = (prop.height - 12) / rows;
    g.fillStyle(COLOR_BRICK, 1);
    g.fillRect(left + 2, top, prop.width - 4, high * rows);
    for (let row = 0; row < rows; row++) {
      const y = top + row * high;
      if (row > 0) {
        SketchGraphics.sketchLine(g, left + 2, y, left + prop.width - 2, y, COLOR_MAIN_INK, 1.5, 107 + row, 0.7, false);
      }
      for (let at = row % 2 === 0 ? 30 : 15; at < prop.width - 6; at += 30) {
        SketchGraphics.sketchLine(g, left + at, y, left + at, y + high, COLOR_MAIN_INK, 1.5, 109 + at + row, 0.7, false);
      }
    }
    SketchGraphics.sketchRect(g, left + 2, top, prop.width - 4, high * rows, COLOR_MAIN_INK, 2.4, 113, 0.94, false);
  }

  /** A parked car. Each part of its top sinks and cracks by itself as people are slammed on it. */
  private drawCar(g: Phaser.GameObjects.Graphics, prop: Prop, shake: number): void {
    const { groundY } = this.config;
    const [trunk, roof, hood] = prop.dents;
    const isJunk = prop.look === 'junk';
    const paint = CAR_PAINT[prop.look ?? 'blue'];
    const { at, line, shape } = this.carPen(g, prop, shake);
    const roofSag = roof * DENT_PX;
    const trunkSag = trunk * DENT_PX;
    const hoodSag = hood * DENT_PX;

    g.fillStyle(COLOR_PAPER_SHADOW, 0.6);
    g.fillEllipse(prop.x, groundY + 2, prop.width * 1.03, 11);

    // The cabin, whose roof gives in the middle
    shape(
      [[-112, 58], [-99, 90], [-88, 94], [-50, 94 - roofSag * 0.6], [-18, 94 - roofSag], [22, 94 - roofSag * 0.5], [50, 94], [60, 90], [88, 56]],
      paint, 2.7,
    );
    const windowTop = (dx: number): number => 86 - roofSag * (1 - Math.min(1, Math.abs(dx + 18) / 75));
    shape([[-99, 60], [-90, 85], [-60, windowTop(-60)], [-24, windowTop(-24)], [-24, 60]], COLOR_GLASS, 2);
    shape([[-14, 60], [-14, windowTop(-14)], [24, windowTop(24)], [52, 85], [74, 60]], COLOR_GLASS, 2);

    // The body, with the trunk at the left and the hood at the right
    shape(
      [
        [-155, 20], [-156, 58], [-146, 64], [-128, 64 - trunkSag], [-106, 62], [-98, 59], [66, 59], [90, 58 - hoodSag * 0.4], [112, 57 - hoodSag], [136, 55 - hoodSag * 0.3], [152, 48], [157, 22], [150, 17], [-148, 17],
      ],
      paint, 2.8,
    );
    line(-152, 37, 153, 35, COLOR_MAIN_INK, 1.4);
    line(-19, 59, -19, 20, COLOR_MAIN_INK, 1.8);
    line(60, 58, 66, 22, COLOR_MAIN_INK, 1.8);
    line(-96, 58, -92, 40, COLOR_MAIN_INK, 1.8);
    line(-42, 49, -28, 49, COLOR_MAIN_INK, 3);
    line(32, 49, 46, 49, COLOR_MAIN_INK, 3);
    if (prop.look === 'taxi') {
      for (let i = 0; i < 9; i++) {
        const { x, y } = at(-88 + i * 18, i % 2 === 0 ? 34 : 28);
        g.fillStyle(COLOR_MAIN_INK, 0.8);
        g.fillRect(x, y, 9, 6);
      }
      const lampUp = 94 - roofSag * 0.9;
      shape([[-34, lampUp], [-31, lampUp + 9], [-5, lampUp + 9], [-2, lampUp]], 0xfff4c2, 1.8);
    }

    // Lights and bumpers
    const headlight = at(150, 42);
    g.fillStyle(hood >= 2 ? COLOR_GRAPHITE : 0xfff4c2, 1);
    g.fillCircle(headlight.x, headlight.y, 6);
    SketchGraphics.sketchCircle(g, headlight.x, headlight.y, 6, COLOR_MAIN_INK, 1.8, 127, 0.9);
    line(-154, 49, -154, 42, COLOR_RED_PEN, 5);
    line(146, 21, 162, 21 - hood * 1.5, COLOR_GRAPHITE, 5);
    line(-146, 21, -161, 21 - trunk * 1.5, COLOR_GRAPHITE, 5);

    // Wheels, or blocks where a junk car's are gone
    for (const [i, dx] of [-98, 104].entries()) {
      if (isJunk && i === 0) {
        const { x, y } = at(dx - 16, 17);
        g.fillStyle(COLOR_BRICK, 1);
        g.fillRect(x, y, 32, 17);
        SketchGraphics.sketchRect(g, x, y, 32, 17, COLOR_MAIN_INK, 2, 131, 0.9, false);
        line(dx - 16, 9, dx + 16, 9, COLOR_MAIN_INK, 1.5);
        continue;
      }
      const wheel = at(dx, 19);
      g.fillStyle(COLOR_RUBBER, 1);
      g.fillCircle(wheel.x, wheel.y, 19);
      SketchGraphics.sketchCircle(g, wheel.x, wheel.y, 19, COLOR_MAIN_INK, 2.8, 133 + dx, 0.94);
      g.fillStyle(COLOR_METAL, 1);
      g.fillCircle(wheel.x, wheel.y, 9);
      SketchGraphics.sketchCircle(g, wheel.x, wheel.y, 9, COLOR_MAIN_INK, 1.7, 135 + dx, 0.9);
    }

    this.drawCarDamage(line, prop, [[-58, 74, -78, 80], [-58, 74, -40, 66], [18, 72, 2, 64], [18, 72, 36, 80], [-58, 74, -70, 63], [-58, 74, -46, 82], [18, 72, 12, 82], [18, 72, 44, 64]]);
    if (isJunk) {
      for (const [dx, up] of [[-130, 44], [-60, 30], [20, 26], [84, 44]]) {
        const { x, y } = at(dx, up);
        g.fillStyle(0xa5673f, 0.5);
        g.fillEllipse(x, y, 20, 9);
      }
    }
  }

  /** The paint job on a show car. */
  private drawCarArt(
    shape: (points: readonly (readonly [number, number])[], fill: number, width: number) => void,
    look: CarLook | null,
  ): void {
    switch (look) {
      case 'flames':
        shape([[152, 27], [124, 38], [92, 44], [50, 45], [70, 38], [14, 41], [46, 33], [-34, 31], [30, 26], [14, 19], [70, 23], [152, 16]], 0xf7c64b, 1.8);
        shape([[152, 23], [122, 32], [88, 36], [70, 34], [88, 29], [60, 28], [96, 23], [152, 18]], 0xf28c38, 1.4);
        break;
      case 'bolt':
        shape([[-148, 46], [-52, 42], [-60, 34], [34, 40], [26, 31], [146, 33], [40, 21], [48, 29], [-44, 22], [-36, 31], [-146, 34]], 0xfbe36a, 1.8);
        break;
    }
  }

  /** A rooftop air conditioner. */
  private drawAirConditioner(g: Phaser.GameObjects.Graphics, prop: Prop): void {
    const { groundY } = this.config;
    const left = prop.x - prop.width / 2;
    const top = groundY - prop.height;
    g.fillStyle(COLOR_PAPER_SHADOW, 0.5);
    g.fillEllipse(prop.x, groundY + 2, prop.width * 1.04, 9);
    for (const at of [10, prop.width - 20]) {
      g.fillStyle(COLOR_GRAPHITE, 1);
      g.fillRect(left + at, groundY - 6, 10, 6);
    }
    g.fillStyle(COLOR_METAL, 1);
    g.fillRect(left, top, prop.width, prop.height - 6);
    SketchGraphics.sketchRect(g, left, top, prop.width, prop.height - 6, COLOR_MAIN_INK, 2.5, 141, 0.94, false);
    SketchGraphics.sketchLine(g, left, top + 7, left + prop.width, top + 7, COLOR_MAIN_INK, 1.6, 143, 0.8, false);
    const fan = { x: left + 34, y: top + 30 };
    g.fillStyle(0xfdfbf4, 1);
    g.fillCircle(fan.x, fan.y, 18);
    SketchGraphics.sketchCircle(g, fan.x, fan.y, 18, COLOR_MAIN_INK, 2, 145, 0.9);
    for (let i = 0; i < 4; i++) {
      const angle = (i * Math.PI) / 2 + 0.5;
      SketchGraphics.sketchLine(g, fan.x, fan.y, fan.x + Math.cos(angle) * 15, fan.y + Math.sin(angle) * 15, COLOR_MAIN_INK, 2.6, 147 + i, 0.8, false);
    }
    for (let y = top + 15; y < groundY - 12; y += 7) {
      SketchGraphics.sketchLine(g, left + 64, y, left + prop.width - 10, y, COLOR_GRAPHITE, 1.6, y, 0.8, false);
    }
  }

  /** Draws from the middle of a car's base, with distances up from the ground. */
  private carPen(g: Phaser.GameObjects.Graphics, prop: Prop, shake: number) {
    const { groundY } = this.config;
    const at = (dx: number, up: number): { x: number; y: number } => ({ x: prop.x + dx + shake, y: groundY - up });
    const line = (x1: number, up1: number, x2: number, up2: number, color = COLOR_MAIN_INK, width = 2): void => {
      const from = at(x1, up1);
      const to = at(x2, up2);
      SketchGraphics.sketchLine(g, from.x, from.y, to.x, to.y, color, width, x1 * 0.3 + up1 + x2 * 0.1, 0.92, false);
    };
    const shape = (points: readonly (readonly [number, number])[], fill: number, width: number): void => {
      const corners = points.map(([dx, up]) => at(dx, up));
      g.fillStyle(fill, 1);
      g.fillPoints(corners, true);
      SketchGraphics.sketchPolyline(g, corners, COLOR_MAIN_INK, width, points[0][0], 0.94, true, false);
    };
    return { at, line, shape };
  }

  /** A low show car with a wing, big wheels, a paint job and a glow. It dents like any other car. */
  private drawSportsCar(g: Phaser.GameObjects.Graphics, prop: Prop, shake: number): void {
    const { at, line, shape } = this.carPen(g, prop, shake);
    const [trunk, roof, hood] = prop.dents;
    const look = prop.look ?? 'flames';
    const paint = CAR_PAINT[look];
    const roofSag = roof * DENT_PX;
    const trunkSag = trunk * DENT_PX;
    const hoodSag = hood * DENT_PX;
    const shadow = at(0, 3);
    g.fillStyle(CAR_GLOW[look] ?? COLOR_PAPER_SHADOW, 0.5);
    g.fillEllipse(shadow.x, shadow.y, prop.width * 0.96, 26);

    // The wing stands up off the trunk
    line(-130, 52 - trunkSag, -136, 72 - trunkSag, COLOR_MAIN_INK, 3.4);
    line(-112, 52 - trunkSag, -117, 72 - trunkSag, COLOR_MAIN_INK, 3.4);
    shape([[-163, 76 - trunkSag], [-159, 83 - trunkSag], [-103, 77 - trunkSag], [-103, 71 - trunkSag]], paint, 2.4);

    // A low cabin that slopes into the tail
    shape(
      [[-108, 50], [-72, 74], [-58, 80], [-38, 80 - roofSag * 0.7], [-22, 80 - roofSag], [0, 80 - roofSag * 0.6], [18, 79], [30, 75], [74, 48]],
      paint, 2.7,
    );
    const windowTop = 73 - roofSag * 0.85;
    shape([[-90, 51], [-64, 70], [-28, windowTop], [-28, 51]], 0x8fa3b8, 2);
    shape([[-19, 51], [-19, windowTop], [22, 72], [57, 50]], 0x8fa3b8, 2);
    line(-10, 55, 4, 68, 0xfdfbf4, 3);

    // A long hood that drops to the nose
    shape(
      [
        [-152, 18], [-157, 44], [-147, 54], [-124, 54 - trunkSag], [-100, 52], [60, 50], [84, 50 - hoodSag * 0.5], [106, 48 - hoodSag], [130, 41 - hoodSag * 0.3], [153, 29], [158, 14], [150, 11], [-146, 11],
      ],
      paint, 2.8,
    );
    this.drawCarArt(shape, look);
    line(-19, 50, -15, 16, COLOR_MAIN_INK, 1.8);
    line(54, 49, 48, 16, COLOR_MAIN_INK, 1.8);
    line(-10, 41, 4, 41, COLOR_MAIN_INK, 3);
    line(-62, 12, 66, 12, COLOR_MAIN_INK, 4);
    line(140, 10, 164, 8 - hood, COLOR_MAIN_INK, 4.5);
    line(-155, 41, -153, 34, COLOR_RED_PEN, 6);
    line(-150, 14, -165, 14 - trunk, COLOR_GRAPHITE, 5);
    shape([[124, 37], [142, 31], [147, 25], [128, 29]], hood >= 2 ? COLOR_GRAPHITE : 0xfff4c2, 1.8);

    for (const dx of [-102, 98]) {
      const wheel = at(dx, 21);
      g.fillStyle(0x4b5563, 1);
      g.fillCircle(wheel.x, wheel.y, 21);
      SketchGraphics.sketchCircle(g, wheel.x, wheel.y, 21, COLOR_MAIN_INK, 2.8, 133 + dx, 0.94);
      g.fillStyle(0xf3f4f6, 1);
      g.fillCircle(wheel.x, wheel.y, 15);
      SketchGraphics.sketchCircle(g, wheel.x, wheel.y, 15, COLOR_MAIN_INK, 1.7, 135 + dx, 0.9);
      for (let spoke = 0; spoke < 5; spoke++) {
        const angle = (spoke * Math.PI * 2) / 5 + 0.3;
        line(dx, 21, dx + Math.cos(angle) * 14, 21 + Math.sin(angle) * 14, COLOR_MAIN_INK, 2.2);
      }
    }
    this.drawCarDamage(line, prop, [[-86, 62, -66, 66], [-46, 60, -34, 70], [2, 62, 22, 58], [2, 62, -12, 54], [-46, 60, -60, 54], [2, 62, 10, 70], [-46, 60, -34, 53], [2, 62, 36, 64]]);
  }

  private drawCarDamage(
    line: (x1: number, up1: number, x2: number, up2: number, color?: number, width?: number) => void,
    prop: Prop,
    cracks: readonly (readonly [number, number, number, number])[],
  ): void {
    // Creases spread from the middle of each dent
    prop.tops.forEach(({ from, to, height }, part) => {
      const x = (from + to) / 2;
      const dents = prop.dents[part];
      const low = height - dents * DENT_PX;
      for (let i = 0; i < dents; i++) {
        const side = i % 2 === 0 ? 1 : -1;
        line(x + side * (2 + i), low - 2, x + side * (13 + i * 4), low - 7 - i * 2, COLOR_MAIN_INK, 1.9);
      }
    });
    // Then the glass goes
    const [, roof, hood] = prop.dents;
    for (const [x1, up1, x2, up2] of cracks.slice(0, roof * 2)) {
      line(x1, up1 - roof * 1.5, x2, up2 - roof * 1.5, COLOR_MAIN_INK, 1.5);
    }
    if (hood >= 3) {
      // Steam from under the hood
      line(118, 60, 112, 74, COLOR_GRAPHITE, 2);
      line(112, 74, 120, 86, COLOR_GRAPHITE, 2);
      line(132, 58, 128, 70, COLOR_GRAPHITE, 2);
    }
  }

  /**
   * Sketched wooden bench. Fighters can walk past it.
   */
  private drawBench(g: Phaser.GameObjects.Graphics, prop: Prop, seed: number): void {
    const { x: benchX, width: benchWidth } = prop;
    const groundY = this.config.groundY;
    const left = benchX - benchWidth * 0.5;
    const right = benchX + benchWidth * 0.5;
    const topY = groundY - prop.height;
    const plankH = 12;

    // Ground contact shadow beneath bench legs
    g.fillStyle(COLOR_PAPER_SHADOW, 0.45);
    g.fillEllipse(benchX, groundY + 2, benchWidth * 0.96, 9);

    // Backrest slat floating slightly behind seat so players clearly read it as a schoolyard bench
    const backrestH = 13;
    const backrestTopY = topY - 26;
    const backLeft = left + 10;
    const backW = benchWidth - 20;

    // Iron backrest support uprights (faint blue-gray pen behind fighters)
    const postLeftX = left + 26;
    const postRightX = right - 26;
    SketchGraphics.sketchLine(
      g,
      postLeftX,
      topY,
      postLeftX - 3,
      backrestTopY + 2,
      COLOR_GRAPHITE,
      2.1,
      seed + 2,
      0.55,
      false,
    );
    SketchGraphics.sketchLine(
      g,
      postRightX,
      topY,
      postRightX + 3,
      backrestTopY + 2,
      COLOR_GRAPHITE,
      2.1,
      seed + 4,
      0.55,
      false,
    );

    g.fillStyle(COLOR_BENCH_WOOD, 0.52);
    g.fillRect(backLeft, backrestTopY, backW, backrestH);
    SketchGraphics.sketchRect(
      g,
      backLeft,
      backrestTopY,
      backW,
      backrestH,
      COLOR_GRAPHITE,
      1.5,
      seed + 6,
      0.56,
      false,
    );
    SketchGraphics.sketchLine(
      g,
      backLeft + 8,
      backrestTopY + backrestH * 0.5,
      backLeft + backW - 8,
      backrestTopY + backrestH * 0.5,
      COLOR_BLUE_PEN,
      0.95,
      seed + 9,
      0.34,
      false,
    );

    // A-frame cast-iron / timber legs & diagonal under-seat braces resting on groundY
    const legSpan = 11;
    // Left leg A-frame
    SketchGraphics.sketchLine(
      g,
      postLeftX - 4,
      topY + plankH,
      postLeftX - legSpan,
      groundY,
      COLOR_MAIN_INK,
      2.5,
      seed + 12,
      0.86,
      true,
    );
    SketchGraphics.sketchLine(
      g,
      postLeftX + 5,
      topY + plankH,
      postLeftX + legSpan * 0.75,
      groundY,
      COLOR_MAIN_INK,
      2.2,
      seed + 15,
      0.82,
      false,
    );
    // Right leg A-frame
    SketchGraphics.sketchLine(
      g,
      postRightX + 4,
      topY + plankH,
      postRightX + legSpan,
      groundY,
      COLOR_MAIN_INK,
      2.5,
      seed + 18,
      0.86,
      true,
    );
    SketchGraphics.sketchLine(
      g,
      postRightX - 5,
      topY + plankH,
      postRightX - legSpan * 0.75,
      groundY,
      COLOR_MAIN_INK,
      2.2,
      seed + 21,
      0.82,
      false,
    );

    // Horizontal stretcher bar & diagonal truss braces under the seat
    const stretcherY = groundY - 22;
    SketchGraphics.sketchLine(
      g,
      postLeftX - 4,
      stretcherY,
      postRightX + 4,
      stretcherY,
      COLOR_MAIN_INK,
      1.8,
      seed + 24,
      0.74,
      false,
    );
    SketchGraphics.sketchLine(
      g,
      postLeftX + 4,
      stretcherY,
      benchX - 18,
      topY + plankH,
      COLOR_BLUE_PEN,
      1.4,
      seed + 27,
      0.58,
      false,
    );
    SketchGraphics.sketchLine(
      g,
      postRightX - 4,
      stretcherY,
      benchX + 18,
      topY + plankH,
      COLOR_BLUE_PEN,
      1.4,
      seed + 29,
      0.58,
      false,
    );

    // Thick jumpable top wooden seat plank at topY = config.groundY - 58
    g.fillStyle(COLOR_BENCH_WOOD, 0.94);
    g.fillRect(left, topY, benchWidth, plankH);
    SketchGraphics.sketchHatchRect(
      g,
      left + 3,
      topY + 2,
      benchWidth - 6,
      plankH - 3,
      11,
      COLOR_BLUE_PEN,
      0.95,
      seed + 33,
      0.22,
    );
    SketchGraphics.sketchRect(
      g,
      left,
      topY,
      benchWidth,
      plankH,
      COLOR_MAIN_INK,
      2.4,
      seed + 36,
      0.92,
      true,
    );

    // Crisp top platform highlight rule & wood grain lines
    SketchGraphics.sketchLine(
      g,
      left + 10,
      topY + 5,
      benchX - 12,
      topY + 5,
      COLOR_MAIN_INK,
      1.05,
      seed + 41,
      0.45,
      false,
    );
    SketchGraphics.sketchLine(
      g,
      benchX + 16,
      topY + 7,
      right - 12,
      topY + 6,
      COLOR_MAIN_INK,
      1.05,
      seed + 43,
      0.45,
      false,
    );

    // Carriage bolt heads at plank ends
    g.fillStyle(COLOR_MAIN_INK, 0.85);
    g.fillCircle(postLeftX, topY + 6, 2.1);
    g.fillCircle(postRightX, topY + 6, 2.1);
  }

  /**
   * Sketched reinforced wooden crate with progressive damage cracks.
   */
  private drawCrate(
    g: Phaser.GameObjects.Graphics,
    prop: Prop,
    seed: number,
    shudderX: number,
  ): void {
    const groundY = this.config.groundY;
    const { width: crateWidth, height: crateHeight } = prop;
    const cx = prop.x + shudderX;
    const left = cx - crateWidth * 0.5;
    const right = cx + crateWidth * 0.5;
    const topY = groundY - crateHeight;
    const frameInset = 10;

    const hpRatio = Math.max(0, Math.min(1, prop.hp / (prop.maxHp ?? 1)));
    const damageRatio = 1 - hpRatio;

    // Ground shadow
    g.fillStyle(COLOR_PAPER_SHADOW, 0.55);
    g.fillEllipse(cx, groundY + 2, crateWidth * 1.08, 10);

    // Warm wooden crate fill + interior slat shading
    g.fillStyle(COLOR_CRATE_WOOD, 0.94);
    g.fillRect(left, topY, crateWidth, crateHeight);

    // Outer perimeter border frame fill tint
    g.fillStyle(COLOR_CRATE_TRIM, 0.65);
    g.fillRect(left, topY, crateWidth, frameInset);
    g.fillRect(left, groundY - frameInset, crateWidth, frameInset);
    g.fillRect(left, topY + frameInset, frameInset, crateHeight - frameInset * 2);
    g.fillRect(right - frameInset, topY + frameInset, frameInset, crateHeight - frameInset * 2);

    SketchGraphics.sketchHatchRect(
      g,
      left + frameInset,
      topY + frameInset,
      crateWidth - frameInset * 2,
      crateHeight - frameInset * 2,
      10,
      COLOR_BLUE_PEN,
      0.95,
      seed + 5,
      0.24,
    );

    // Horizontal interior plank seams
    const innerLeft = left + frameInset;
    const innerRight = right - frameInset;
    for (let s = 1; s <= 2; s++) {
      const sy = topY + frameInset + ((crateHeight - frameInset * 2) * s) / 3;
      SketchGraphics.sketchLine(
        g,
        innerLeft,
        sy,
        innerRight,
        sy,
        COLOR_MAIN_INK,
        1.15,
        seed + 10 + s * 3,
        0.48,
        false,
      );
    }

    // Diagonal reinforced cross-brace plank across crate interior
    SketchGraphics.sketchLine(
      g,
      innerLeft + 2,
      groundY - frameInset - 2,
      innerRight - 2,
      topY + frameInset + 2,
      COLOR_MAIN_INK,
      2.1,
      seed + 21,
      0.78,
      true,
    );
    SketchGraphics.sketchLine(
      g,
      innerLeft + 7,
      groundY - frameInset - 2,
      innerRight - 2,
      topY + frameInset + 7,
      COLOR_MAIN_INK,
      1.35,
      seed + 24,
      0.58,
      false,
    );

    // Inner & outer crate frame borders
    SketchGraphics.sketchRect(
      g,
      innerLeft,
      topY + frameInset,
      crateWidth - frameInset * 2,
      crateHeight - frameInset * 2,
      COLOR_MAIN_INK,
      1.6,
      seed + 29,
      0.78,
      false,
    );
    SketchGraphics.sketchRect(
      g,
      left,
      topY,
      crateWidth,
      crateHeight,
      COLOR_MAIN_INK,
      2.5,
      seed + 35,
      0.94,
      true,
    );

    // Corner rivet dots
    const rivetOffsets: ReadonlyArray<readonly [number, number]> = [
      [left + 5, topY + 5],
      [right - 5, topY + 5],
      [left + 5, groundY - 5],
      [right - 5, groundY - 5],
    ];
    g.fillStyle(COLOR_MAIN_INK, 0.85);
    for (let i = 0; i < rivetOffsets.length; i++) {
      g.fillCircle(rivetOffsets[i][0], rivetOffsets[i][1], 2.0);
    }

    // Progressive hand-drawn damage cracks as HP drops
    if (damageRatio > 0.05) {
      const midY = topY + crateHeight * 0.5;

      // Stage 1 cracks (any damage taken: 1..29 HP)
      SketchGraphics.sketchPolyline(
        g,
        [
          { x: left + 12, y: topY + 18 },
          { x: cx - 7, y: midY - 6 },
          { x: cx + 4, y: midY + 5 },
        ],
        COLOR_MAIN_INK,
        1.9,
        seed + 51,
        0.88,
        false,
        false,
      );

      // Stage 2 deeper branching cracks (HP <= 20)
      if (damageRatio >= 0.33) {
        SketchGraphics.sketchPolyline(
          g,
          [
            { x: cx - 7, y: midY - 6 },
            { x: cx - 18, y: midY + 14 },
            { x: left + 8, y: groundY - 12 },
          ],
          COLOR_MAIN_INK,
          2.1,
          seed + 61,
          0.9,
          false,
          false,
        );
        SketchGraphics.sketchPolyline(
          g,
          [
            { x: right - 6, y: topY + 24 },
            { x: cx + 11, y: midY - 2 },
            { x: cx + 4, y: midY + 5 },
          ],
          COLOR_RED_PEN,
          1.7,
          seed + 67,
          0.78,
          false,
          false,
        );
      }

      // Stage 3 critical spiderweb fractures & stress ticks (HP <= 10)
      if (damageRatio >= 0.66) {
        SketchGraphics.sketchPolyline(
          g,
          [
            { x: cx + 4, y: midY + 5 },
            { x: cx + 16, y: midY + 20 },
            { x: right - 9, y: groundY - 8 },
          ],
          COLOR_MAIN_INK,
          2.3,
          seed + 77,
          0.94,
          false,
          true,
        );
        SketchGraphics.sketchPolyline(
          g,
          [
            { x: cx - 2, y: topY + 3 },
            { x: cx + 3, y: topY + 20 },
            { x: cx - 7, y: midY - 6 },
          ],
          COLOR_RED_PEN,
          1.9,
          seed + 83,
          0.86,
          false,
          false,
        );
        // Comic stress lines radiating above near-broken crate
        SketchGraphics.sketchLine(
          g,
          left - 7,
          topY - 4,
          left - 2,
          topY + 2,
          COLOR_RED_PEN,
          1.5,
          seed + 91,
          0.75,
          false,
        );
        SketchGraphics.sketchLine(
          g,
          right + 7,
          topY - 4,
          right + 2,
          topY + 2,
          COLOR_RED_PEN,
          1.5,
          seed + 93,
          0.75,
          false,
        );
      }
    }
  }

  /**
   * Subtle broken plank stubs on the floor where the shattered crate stood.
   */
  private drawRemnants(g: Phaser.GameObjects.Graphics, { x }: Prop, seed: number): void {
    const groundY = this.config.groundY;
    SketchGraphics.sketchLine(
      g,
      x - 28,
      groundY - 2,
      x - 9,
      groundY - 6,
      COLOR_GRAPHITE,
      2.0,
      seed + 1,
      0.52,
      false,
    );
    SketchGraphics.sketchLine(
      g,
      x + 7,
      groundY - 5,
      x + 27,
      groundY - 1,
      COLOR_GRAPHITE,
      2.0,
      seed + 5,
      0.52,
      false,
    );
  }

  private drawSplinters(
    g: Phaser.GameObjects.Graphics,
    timeMs: number,
  ): void {
    for (let i = 0; i < this.splinters.length; i++) {
      const sp = this.splinters[i];
      const progress = Math.max(0, Math.min(1, (timeMs - sp.bornAtMs) / sp.durationMs));
      const alpha = (1 - progress * progress) * 0.92;
      const dx = Math.cos(sp.angle) * sp.halfLen;
      const dy = Math.sin(sp.angle) * sp.halfLen;

      SketchGraphics.sketchLine(
        g,
        sp.x - dx,
        sp.y - dy,
        sp.x + dx,
        sp.y + dy,
        sp.color,
        sp.thickness,
        sp.salt * 3.7,
        alpha,
        false,
      );
    }
  }
}
