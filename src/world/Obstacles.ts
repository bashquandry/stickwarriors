import type Phaser from 'phaser';
import { SketchGraphics } from '../rendering/SketchGraphics';
import {
  BENCH_HEIGHT,
  BENCH_WIDTH,
  BENCH_X,
  CRATE_HEIGHT,
  CRATE_MAX_HP,
  CRATE_WIDTH,
  CRATE_X,
  type CrateHit,
  type Obstacles,
} from '../sim/Obstacles';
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

const CRATE_SHUDDER_MS = 150;

// Notebook ink & warm wood-wash palette matching NotebookStage
const COLOR_MAIN_INK = 0x182030;
const COLOR_BLUE_PEN = 0x1d3f7a;
const COLOR_RED_PEN = 0xc63636;
const COLOR_GRAPHITE = 0x525a66;
const COLOR_BENCH_WOOD = 0xead9b5;
const COLOR_CRATE_WOOD = 0xe6d1a4;
const COLOR_CRATE_TRIM = 0xd7be8a;
const COLOR_PAPER_SHADOW = 0xd8cfc0;

/**
 * Dynamic 2D notebook arena structures:
 * 1. Pass-through wooden schoolyard bench platform at x = -460 (jump onto or run past).
 * 2. Solid destructible reinforced wooden crate barrier at x = 460 (blocks ground movement,
 *    supports standing on top, cracks progressively under attack, and shatters into ink splinters
 *    while spawning a power-up item pickup).
 */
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

    const shudderActive =
      this.state.crateHp > 0 &&
      this.state.lastCrateHitMs >= 0 &&
      timeMs - this.state.lastCrateHitMs < CRATE_SHUDDER_MS;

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

  /** Throws splinters where a strike landed on the crate, or across all of it when it breaks. */
  public showCrateHit(hit: CrateHit): void {
    this.dirty = true;
    if (hit.drop) {
      this.spawnSplinters(
        CRATE_X,
        this.config.groundY - CRATE_HEIGHT * 0.5,
        15,
        hit.pushDir,
        true,
      );
    } else {
      this.spawnSplinters(hit.x, hit.y, 4, hit.pushDir, false);
    }
  }

  /**
   * Redraws the repaired crate and clears transient splinters.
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
    if (this.state.isBare) {
      return;
    }

    this.drawPassThroughBench(g, 31);

    if (this.state.crateHp > 0) {
      let shudderX = 0;
      if (this.state.lastCrateHitMs >= 0) {
        const sinceHit = timeMs - this.state.lastCrateHitMs;
        if (sinceHit >= 0 && sinceHit < CRATE_SHUDDER_MS) {
          const decay = 1 - sinceHit / CRATE_SHUDDER_MS;
          shudderX = Math.sin(sinceHit * 0.14) * 4.5 * decay;
        }
      }
      this.drawDestructibleCrate(g, 137, shudderX);
    } else {
      this.drawBrokenCrateRemnants(g, 193);
    }

    if (this.splinters.length > 0) {
      this.drawSplinters(g, timeMs);
    }
  }

  /**
   * Sketched wooden schoolyard bench / courtyard desk at x = -460 (pass-through platform).
   */
  private drawPassThroughBench(g: Phaser.GameObjects.Graphics, seed: number): void {
    const groundY = this.config.groundY;
    const left = BENCH_X - BENCH_WIDTH * 0.5;
    const right = BENCH_X + BENCH_WIDTH * 0.5;
    const topY = groundY - BENCH_HEIGHT;
    const plankH = 12;

    // Ground contact shadow beneath bench legs
    g.fillStyle(COLOR_PAPER_SHADOW, 0.45);
    g.fillEllipse(BENCH_X, groundY + 2, BENCH_WIDTH * 0.96, 9);

    // Backrest slat floating slightly behind seat so players clearly read it as a schoolyard bench
    const backrestH = 13;
    const backrestTopY = topY - 26;
    const backLeft = left + 10;
    const backW = BENCH_WIDTH - 20;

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
      BENCH_X - 18,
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
      BENCH_X + 18,
      topY + plankH,
      COLOR_BLUE_PEN,
      1.4,
      seed + 29,
      0.58,
      false,
    );

    // Thick jumpable top wooden seat plank at topY = config.groundY - 58
    g.fillStyle(COLOR_BENCH_WOOD, 0.94);
    g.fillRect(left, topY, BENCH_WIDTH, plankH);
    SketchGraphics.sketchHatchRect(
      g,
      left + 3,
      topY + 2,
      BENCH_WIDTH - 6,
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
      BENCH_WIDTH,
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
      BENCH_X - 12,
      topY + 5,
      COLOR_MAIN_INK,
      1.05,
      seed + 41,
      0.45,
      false,
    );
    SketchGraphics.sketchLine(
      g,
      BENCH_X + 16,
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
   * Sketched reinforced wooden defense crate at x = 460 with progressive damage cracks.
   */
  private drawDestructibleCrate(
    g: Phaser.GameObjects.Graphics,
    seed: number,
    shudderX: number,
  ): void {
    const groundY = this.config.groundY;
    const cx = CRATE_X + shudderX;
    const left = cx - CRATE_WIDTH * 0.5;
    const right = cx + CRATE_WIDTH * 0.5;
    const topY = groundY - CRATE_HEIGHT;
    const frameInset = 10;

    const hpRatio = Math.max(0, Math.min(1, this.state.crateHp / CRATE_MAX_HP));
    const damageRatio = 1 - hpRatio;

    // Ground shadow
    g.fillStyle(COLOR_PAPER_SHADOW, 0.55);
    g.fillEllipse(cx, groundY + 2, CRATE_WIDTH * 1.08, 10);

    // Warm wooden crate fill + interior slat shading
    g.fillStyle(COLOR_CRATE_WOOD, 0.94);
    g.fillRect(left, topY, CRATE_WIDTH, CRATE_HEIGHT);

    // Outer perimeter border frame fill tint
    g.fillStyle(COLOR_CRATE_TRIM, 0.65);
    g.fillRect(left, topY, CRATE_WIDTH, frameInset);
    g.fillRect(left, groundY - frameInset, CRATE_WIDTH, frameInset);
    g.fillRect(left, topY + frameInset, frameInset, CRATE_HEIGHT - frameInset * 2);
    g.fillRect(right - frameInset, topY + frameInset, frameInset, CRATE_HEIGHT - frameInset * 2);

    SketchGraphics.sketchHatchRect(
      g,
      left + frameInset,
      topY + frameInset,
      CRATE_WIDTH - frameInset * 2,
      CRATE_HEIGHT - frameInset * 2,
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
      const sy = topY + frameInset + ((CRATE_HEIGHT - frameInset * 2) * s) / 3;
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
      CRATE_WIDTH - frameInset * 2,
      CRATE_HEIGHT - frameInset * 2,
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
      CRATE_WIDTH,
      CRATE_HEIGHT,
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
      const midY = topY + CRATE_HEIGHT * 0.5;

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
  private drawBrokenCrateRemnants(g: Phaser.GameObjects.Graphics, seed: number): void {
    const groundY = this.config.groundY;
    SketchGraphics.sketchLine(
      g,
      CRATE_X - 28,
      groundY - 2,
      CRATE_X - 9,
      groundY - 6,
      COLOR_GRAPHITE,
      2.0,
      seed + 1,
      0.52,
      false,
    );
    SketchGraphics.sketchLine(
      g,
      CRATE_X + 7,
      groundY - 5,
      CRATE_X + 27,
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
