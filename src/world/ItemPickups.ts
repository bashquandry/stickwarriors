import type Phaser from 'phaser';
import { SketchGraphics } from '../rendering/SketchGraphics';
import type { Pickup, Pickups } from '../sim/Pickups';
import type { ItemKind } from '../types';

interface CollectFlash {
  x: number;
  y: number;
  color: number;
  elapsedSec: number;
  durationSec: number;
  seed: number;
}

const COLOR_MAIN_INK = 0x182030;
const COLOR_CHARGE_GOLD = 0xd97706;
const COLOR_CHARGE_ACCENT = 0xc63636;
const COLOR_SPEED_TEAL = 0x0284c7;
const COLOR_SPEED_ACCENT = 0x0d9488;
const COLOR_CYBER_VIOLET = 0x7c3aed;
const COLOR_CYBER_CYAN = 0x0284c7;
const COLOR_PAPER_GLOW = 0xfdf9ee;
const COLOR_SHADOW = 0xd4cbb8;

/**
 * Hand-drawn bobbing notebook doodle power-up pickups:
 * - 'special_charge': starred lightning emblem
 * - 'speed_boost': winged motion chevron
 * - 'cyber_gun': sketched futuristic ray-pistol with tiny ink halo
 */
export class ItemPickups {
  private readonly graphics: Phaser.GameObjects.Graphics;
  private readonly state: Pickups;
  private flashes: CollectFlash[];
  private destroyed: boolean;

  public constructor(scene: Phaser.Scene, state: Pickups) {
    this.state = state;
    this.graphics = scene.add.graphics();
    this.graphics.setScrollFactor(1.0, 1.0);
    this.graphics.setDepth(18);

    this.flashes = [];
    this.destroyed = false;
  }

  /**
   * Advances collection bursts and renders all active doodle pickups.
   */
  public update(dtSec: number, timeMs: number): void {
    if (this.destroyed) {
      return;
    }

    const safeDt = dtSec > 0 ? Math.min(dtSec, 0.05) : 0;

    for (let i = this.flashes.length - 1; i >= 0; i--) {
      const fl = this.flashes[i];
      fl.elapsedSec += safeDt;
      if (fl.elapsedSec >= fl.durationSec) {
        this.flashes.splice(i, 1);
      }
    }

    const g = this.graphics;
    g.clear();

    if (this.state.active.length === 0 && this.flashes.length === 0) {
      return;
    }

    for (let i = 0; i < this.state.active.length; i++) {
      const p = this.state.active[i];
      const itemSeed = p.id * 29.3;
      const popScale = p.ageSec < 0.16 ? 0.55 + (p.ageSec / 0.16) * 0.45 : 1.0;
      this.drawPickup(g, p, itemSeed, timeMs, popScale);
    }

    for (let i = 0; i < this.flashes.length; i++) {
      const fl = this.flashes[i];
      const t = Math.max(0, Math.min(1, fl.elapsedSec / fl.durationSec));
      const radius = 14 + t * 24;
      const alpha = (1 - t) * 0.82;
      SketchGraphics.sketchBurst(
        g,
        fl.x,
        fl.y,
        radius,
        7,
        fl.color,
        1.9,
        fl.seed,
        alpha,
      );
    }
  }

  /** Bursts where a fighter just collected an item. */
  public showCollected(pickup: Pickup): void {
    this.flashes.push({
      x: pickup.baseX,
      y: pickup.bobY,
      color: this.getAccentColor(pickup.kind),
      elapsedSec: 0,
      durationSec: 0.24,
      seed: pickup.id * 13.1,
    });
  }

  /**
   * Clears visual bursts.
   */
  public clear(): void {
    this.flashes = [];
    if (!this.destroyed) {
      this.graphics.clear();
    }
  }

  /**
   * Releases the Phaser Graphics layer owned by ItemPickups.
   */
  public destroy(): void {
    if (this.destroyed) {
      return;
    }
    this.destroyed = true;
    this.flashes = [];
    this.graphics.destroy();
  }

  private getAccentColor(kind: ItemKind): number {
    switch (kind) {
      case 'special_charge':
        return COLOR_CHARGE_GOLD;
      case 'speed_boost':
        return COLOR_SPEED_TEAL;
      case 'cyber_gun':
        return COLOR_CYBER_VIOLET;
    }
  }

  private drawPickup(
    g: Phaser.GameObjects.Graphics,
    p: Pickup,
    seed: number,
    timeMs: number,
    scale: number,
  ): void {
    const cx = p.baseX;
    const cy = p.bobY;
    const accent = this.getAccentColor(p.kind);

    // Subtle paper contact shadow below the floating emblem
    const bobRatio = (cy - p.baseY) / 5.5;
    const shadowW = (26 - bobRatio * 4) * scale;
    g.fillStyle(COLOR_SHADOW, 0.42);
    g.fillEllipse(cx, p.baseY + 28, shadowW, 6.5 * scale);

    // Soft paper badge disc so the doodle reads crisply over stage lines
    const auraR = 20 * scale;
    g.fillStyle(COLOR_PAPER_GLOW, 0.86);
    g.fillCircle(cx, cy, auraR - 1.5);

    // Sketchy double aura ring + orbiting arc flourish
    SketchGraphics.sketchCircle(g, cx, cy, auraR, accent, 1.8, seed, 0.78);
    const orbitAngle = timeMs * 0.0028 + p.phase;
    SketchGraphics.sketchArc(
      g,
      cx,
      cy,
      auraR + 4.5 * scale,
      orbitAngle,
      orbitAngle + Math.PI * 0.62,
      accent,
      1.35,
      seed + 4.3,
      0.58,
    );
    SketchGraphics.sketchArc(
      g,
      cx,
      cy,
      auraR + 4.5 * scale,
      orbitAngle + Math.PI,
      orbitAngle + Math.PI * 1.62,
      accent,
      1.35,
      seed + 7.9,
      0.58,
    );

    switch (p.kind) {
      case 'special_charge':
        this.drawSpecialChargeEmblem(g, cx, cy, scale, seed + 15);
        break;
      case 'speed_boost':
        this.drawSpeedBoostEmblem(g, cx, cy, scale, seed + 15);
        break;
      case 'cyber_gun':
        this.drawCyberGunEmblem(g, cx, cy, scale, seed + 15);
        break;
    }
  }

  /**
   * 'special_charge': starred comic burst + bold hand-drawn lightning bolt emblem.
   */
  private drawSpecialChargeEmblem(
    g: Phaser.GameObjects.Graphics,
    cx: number,
    cy: number,
    s: number,
    seed: number,
  ): void {
    // 6-ray comic star halo behind lightning bolt
    SketchGraphics.sketchBurst(
      g,
      cx,
      cy,
      15.5 * s,
      6,
      COLOR_CHARGE_ACCENT,
      1.25,
      seed,
      0.52,
    );

    // Classic jagged notebook lightning bolt polygon
    const bolt = [
      { x: cx + 3 * s, y: cy - 14 * s },
      { x: cx - 8 * s, y: cy + 1 * s },
      { x: cx - 1 * s, y: cy + 1 * s },
      { x: cx - 4 * s, y: cy + 14 * s },
      { x: cx + 8 * s, y: cy - 2 * s },
      { x: cx + 1 * s, y: cy - 2 * s },
    ];

    g.fillStyle(COLOR_CHARGE_GOLD, 0.36);
    g.beginPath();
    g.moveTo(bolt[0].x, bolt[0].y);
    for (let i = 1; i < bolt.length; i++) {
      g.lineTo(bolt[i].x, bolt[i].y);
    }
    g.closePath();
    g.fillPath();

    SketchGraphics.sketchPolyline(
      g,
      bolt,
      COLOR_MAIN_INK,
      2.1,
      seed + 6.1,
      0.94,
      true,
      true,
    );
  }

  /**
   * 'speed_boost': winged motion double-chevron with trailing speed dashes.
   */
  private drawSpeedBoostEmblem(
    g: Phaser.GameObjects.Graphics,
    cx: number,
    cy: number,
    s: number,
    seed: number,
  ): void {
    // Swept upper & lower sketched feather wings flanking left side
    SketchGraphics.sketchPolyline(
      g,
      [
        { x: cx - 3 * s, y: cy - 3 * s },
        { x: cx - 14 * s, y: cy - 11 * s },
        { x: cx - 9 * s, y: cy - 3 * s },
        { x: cx - 16 * s, y: cy - 4 * s },
        { x: cx - 6 * s, y: cy + 1 * s },
      ],
      COLOR_SPEED_ACCENT,
      1.55,
      seed + 2.3,
      0.84,
      false,
      false,
    );
    SketchGraphics.sketchPolyline(
      g,
      [
        { x: cx - 3 * s, y: cy + 3 * s },
        { x: cx - 14 * s, y: cy + 11 * s },
        { x: cx - 9 * s, y: cy + 4 * s },
      ],
      COLOR_SPEED_ACCENT,
      1.45,
      seed + 5.7,
      0.78,
      false,
      false,
    );

    // Bold double forward motion chevrons (>>)
    SketchGraphics.sketchPolyline(
      g,
      [
        { x: cx - 3 * s, y: cy - 9 * s },
        { x: cx + 6 * s, y: cy },
        { x: cx - 3 * s, y: cy + 9 * s },
      ],
      COLOR_SPEED_TEAL,
      2.2,
      seed + 9.1,
      0.92,
      false,
      true,
    );
    SketchGraphics.sketchPolyline(
      g,
      [
        { x: cx + 4 * s, y: cy - 9 * s },
        { x: cx + 13 * s, y: cy },
        { x: cx + 4 * s, y: cy + 9 * s },
      ],
      COLOR_MAIN_INK,
      2.3,
      seed + 13.7,
      0.94,
      false,
      true,
    );
  }

  /**
   * 'cyber_gun': sketched futuristic ray-pistol with tiny floating ink halo & emitter sparks.
   */
  private drawCyberGunEmblem(
    g: Phaser.GameObjects.Graphics,
    cx: number,
    cy: number,
    s: number,
    seed: number,
  ): void {
    // Tiny floating ink halo above the ray-pistol barrel
    SketchGraphics.sketchArc(
      g,
      cx + 1 * s,
      cy - 12 * s,
      8.5 * s,
      -Math.PI * 0.95,
      Math.PI * 0.95,
      COLOR_CYBER_VIOLET,
      1.4,
      seed + 1.9,
      0.82,
    );

    // Sleek ray-pistol body & barrel outline
    const body = [
      { x: cx - 12 * s, y: cy - 4 * s },
      { x: cx + 7 * s, y: cy - 5 * s },
      { x: cx + 9 * s, y: cy - 1 * s },
      { x: cx - 2 * s, y: cy + 1 * s },
      { x: cx - 6 * s, y: cy + 11 * s },
      { x: cx - 12 * s, y: cy + 10 * s },
      { x: cx - 9 * s, y: cy + 1 * s },
      { x: cx - 13 * s, y: cy - 1 * s },
    ];

    g.fillStyle(COLOR_CYBER_VIOLET, 0.22);
    g.beginPath();
    g.moveTo(body[0].x, body[0].y);
    for (let i = 1; i < body.length; i++) {
      g.lineTo(body[i].x, body[i].y);
    }
    g.closePath();
    g.fillPath();

    SketchGraphics.sketchPolyline(
      g,
      body,
      COLOR_MAIN_INK,
      1.95,
      seed + 5.3,
      0.94,
      true,
      true,
    );

    // Ray-emitter muzzle dish & glowing energy core rings
    SketchGraphics.sketchLine(
      g,
      cx + 8 * s,
      cy - 3 * s,
      cx + 14 * s,
      cy - 3 * s,
      COLOR_MAIN_INK,
      2.1,
      seed + 11.7,
      0.92,
      false,
    );
    SketchGraphics.sketchLine(
      g,
      cx + 11 * s,
      cy - 7 * s,
      cx + 11 * s,
      cy + 1 * s,
      COLOR_CYBER_CYAN,
      1.6,
      seed + 14.1,
      0.88,
      false,
    );
    SketchGraphics.sketchCircle(
      g,
      cx + 14.5 * s,
      cy - 3 * s,
      2.4 * s,
      COLOR_CYBER_CYAN,
      1.4,
      seed + 17.3,
      0.9,
    );

    // Energy coil ribs along top slide
    for (let r = -6; r <= 2; r += 4) {
      SketchGraphics.sketchLine(
        g,
        cx + r * s,
        cy - 5 * s,
        cx + r * s,
        cy - 1 * s,
        COLOR_CYBER_VIOLET,
        1.2,
        seed + 22 + r,
        0.78,
        false,
      );
    }
  }
}
