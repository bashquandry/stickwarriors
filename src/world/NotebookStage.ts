import type Phaser from 'phaser';
import { SketchGraphics } from '../rendering/SketchGraphics';
import type { StageConfig } from '../types';

type GlyphSegment = readonly [number, number, number, number];

const GLYPH_STROKES: Readonly<Record<string, ReadonlyArray<GlyphSegment>>> = {
  A: [
    [0, 1, 0.5, 0],
    [0.5, 0, 1, 1],
    [0.2, 0.62, 0.8, 0.62],
  ],
  B: [
    [0.08, 0, 0.08, 1],
    [0.08, 0, 0.78, 0.08],
    [0.78, 0.08, 0.82, 0.44],
    [0.82, 0.44, 0.08, 0.5],
    [0.08, 0.5, 0.88, 0.58],
    [0.88, 0.58, 0.86, 0.92],
    [0.86, 0.92, 0.08, 1],
  ],
  C: [
    [0.92, 0.16, 0.28, 0.04],
    [0.28, 0.04, 0.06, 0.5],
    [0.06, 0.5, 0.28, 0.96],
    [0.28, 0.96, 0.92, 0.84],
  ],
  E: [
    [0.1, 0, 0.1, 1],
    [0.1, 0, 0.9, 0],
    [0.1, 0.5, 0.76, 0.5],
    [0.1, 1, 0.92, 1],
  ],
  G: [
    [0.9, 0.16, 0.26, 0.04],
    [0.26, 0.04, 0.06, 0.5],
    [0.06, 0.5, 0.26, 0.96],
    [0.26, 0.96, 0.9, 0.88],
    [0.9, 0.88, 0.9, 0.52],
    [0.52, 0.52, 0.94, 0.52],
  ],
  H: [
    [0.1, 0, 0.1, 1],
    [0.9, 0, 0.9, 1],
    [0.1, 0.5, 0.9, 0.5],
  ],
  I: [
    [0.18, 0, 0.82, 0],
    [0.5, 0, 0.5, 1],
    [0.18, 1, 0.82, 1],
  ],
  K: [
    [0.1, 0, 0.1, 1],
    [0.88, 0, 0.14, 0.52],
    [0.26, 0.44, 0.92, 1],
  ],
  L: [
    [0.12, 0, 0.12, 1],
    [0.12, 1, 0.92, 1],
  ],
  M: [
    [0.06, 1, 0.1, 0],
    [0.1, 0, 0.5, 0.62],
    [0.5, 0.62, 0.9, 0],
    [0.9, 0, 0.94, 1],
  ],
  N: [
    [0.1, 1, 0.1, 0],
    [0.1, 0, 0.9, 1],
    [0.9, 1, 0.9, 0],
  ],
  P: [
    [0.1, 0, 0.1, 1],
    [0.1, 0, 0.84, 0.08],
    [0.84, 0.08, 0.86, 0.46],
    [0.86, 0.46, 0.1, 0.54],
  ],
  R: [
    [0.1, 0, 0.1, 1],
    [0.1, 0, 0.84, 0.08],
    [0.84, 0.08, 0.84, 0.45],
    [0.84, 0.45, 0.1, 0.52],
    [0.44, 0.5, 0.92, 1],
  ],
  S: [
    [0.88, 0.14, 0.22, 0.04],
    [0.22, 0.04, 0.1, 0.42],
    [0.1, 0.42, 0.88, 0.58],
    [0.88, 0.58, 0.82, 0.94],
    [0.82, 0.94, 0.1, 0.88],
  ],
  W: [
    [0.04, 0, 0.24, 1],
    [0.24, 1, 0.5, 0.38],
    [0.5, 0.38, 0.76, 1],
    [0.76, 1, 0.96, 0],
  ],
  X: [
    [0.08, 0, 0.92, 1],
    [0.92, 0, 0.08, 1],
  ],
  Y: [
    [0.08, 0, 0.5, 0.52],
    [0.92, 0, 0.5, 0.52],
    [0.5, 0.52, 0.5, 1],
  ],
  '0': [
    [0.22, 0.04, 0.78, 0.04],
    [0.78, 0.04, 0.9, 0.5],
    [0.9, 0.5, 0.78, 0.96],
    [0.78, 0.96, 0.22, 0.96],
    [0.22, 0.96, 0.1, 0.5],
    [0.1, 0.5, 0.22, 0.04],
  ],
  '1': [
    [0.22, 0.22, 0.52, 0],
    [0.52, 0, 0.52, 1],
    [0.2, 1, 0.84, 1],
  ],
  '2': [
    [0.12, 0.22, 0.52, 0.02],
    [0.52, 0.02, 0.88, 0.24],
    [0.88, 0.24, 0.1, 1],
    [0.1, 1, 0.92, 1],
  ],
  '3': [
    [0.14, 0.12, 0.84, 0.06],
    [0.84, 0.06, 0.78, 0.48],
    [0.34, 0.48, 0.88, 0.54],
    [0.88, 0.54, 0.82, 0.94],
    [0.82, 0.94, 0.12, 0.9],
  ],
  '6': [
    [0.82, 0.08, 0.24, 0.12],
    [0.24, 0.12, 0.1, 0.88],
    [0.1, 0.88, 0.82, 0.94],
    [0.82, 0.94, 0.86, 0.56],
    [0.86, 0.56, 0.14, 0.52],
  ],
  '7': [
    [0.1, 0.04, 0.92, 0.04],
    [0.92, 0.04, 0.34, 1],
  ],
  '9': [
    [0.86, 0.48, 0.14, 0.46],
    [0.14, 0.46, 0.16, 0.06],
    [0.16, 0.06, 0.86, 0.08],
    [0.86, 0.08, 0.76, 1],
  ],
  '+': [
    [0.5, 0.2, 0.5, 0.8],
    [0.16, 0.5, 0.84, 0.5],
  ],
  '-': [[0.18, 0.5, 0.82, 0.5]],
  '=': [
    [0.15, 0.36, 0.85, 0.36],
    [0.15, 0.66, 0.85, 0.66],
  ],
  ':': [
    [0.45, 0.26, 0.55, 0.34],
    [0.45, 0.68, 0.55, 0.76],
  ],
  '!': [
    [0.5, 0, 0.48, 0.7],
    [0.46, 0.88, 0.54, 0.98],
  ],
  '²': [
    [0.15, 0.1, 0.65, 0.02],
    [0.65, 0.02, 0.72, 0.24],
    [0.72, 0.24, 0.12, 0.48],
    [0.12, 0.48, 0.78, 0.48],
  ],
};

// Authentic school notebook paper & pen colors
const COLOR_PAPER = 0xf6f2e7;
const COLOR_PAPER_SHADOW = 0xe9e2d0;
const COLOR_CYAN_RULE = 0x78bedb;
const COLOR_RED_MARGIN = 0xd65353;
const COLOR_BINDER_HOLE = 0xd3cbb8;
const COLOR_SPIRAL_WIRE = 0x626873;
const COLOR_SPIRAL_SHINE = 0xa7adb8;
const COLOR_SMUDGE = 0x8f8b82;
const COLOR_GRAPHITE_FAINT = 0x606670;
const COLOR_MID_INK = 0x323f54;
const COLOR_MID_BLUE = 0x2b4570;
const COLOR_MAIN_INK = 0x182030;
const COLOR_BLUE_PEN = 0x1d3f7a;
const COLOR_RED_PEN = 0xc63636;
const COLOR_RULER_FILL = 0xead9a7;
const COLOR_BOOK_BLUE = 0xc9d7ea;
const COLOR_BOOK_RED = 0xead0cc;
const COLOR_BOOK_GREEN = 0xcfe0cc;

/**
 * Multi-layer parallax hand-drawn school notebook stage.
 * Renders 5 distinct scroll-factor layers spanning wide bounds (-2800..2800, -1600..1600+)
 * and updates ink boil strictly on quantized ~9fps flipbook ticks.
 */
export class NotebookStage {
  private readonly scene: Phaser.Scene;
  private readonly config: StageConfig;
  private readonly layer0Paper: Phaser.GameObjects.Graphics;
  private readonly layer1Distant: Phaser.GameObjects.Graphics;
  private readonly layer2Midground: Phaser.GameObjects.Graphics;
  private readonly layer3Arena: Phaser.GameObjects.Graphics;
  private readonly layer4Foreground: Phaser.GameObjects.Graphics;

  private readonly minX: number;
  private readonly maxX: number;
  private readonly minY: number;
  private readonly maxY: number;
  private readonly stageCenterX: number;

  private viewW: number;
  private viewH: number;
  private refScrollX: number;
  private refScrollY: number;

  private lastBoilSeed: number;
  private destroyed: boolean;

  public constructor(scene: Phaser.Scene, config: StageConfig) {
    this.scene = scene;
    this.config = {
      worldLeft: config.worldLeft,
      worldRight: config.worldRight,
      groundY: config.groundY,
    };

    this.viewW = scene.scale.width > 0 ? scene.scale.width : 1280;
    this.viewH = scene.scale.height > 0 ? scene.scale.height : 720;

    this.stageCenterX = (this.config.worldLeft + this.config.worldRight) * 0.5;
    this.refScrollX = this.stageCenterX - this.viewW * 0.5;
    this.refScrollY = this.config.groundY - 75 - this.viewH * 0.5;

    // Generous bounds (-4600..4600, -3000..3000) guaranteeing zoom <= 0.5 never reveals void
    this.minX = Math.min(-4600, this.config.worldLeft - 3600);
    this.maxX = Math.max(4600, this.config.worldRight + 3600);
    this.minY = Math.min(-3000, this.config.groundY - 3000);
    this.maxY = Math.max(3000, this.config.groundY + 3000);

    this.layer0Paper = scene.add.graphics();
    this.layer0Paper.setScrollFactor(0.05, 0.05);
    this.layer0Paper.setDepth(0);

    this.layer1Distant = scene.add.graphics();
    this.layer1Distant.setScrollFactor(0.2, 0.2);
    this.layer1Distant.setDepth(2);

    this.layer2Midground = scene.add.graphics();
    this.layer2Midground.setScrollFactor(0.5, 0.5);
    this.layer2Midground.setDepth(5);

    this.layer3Arena = scene.add.graphics();
    this.layer3Arena.setScrollFactor(1.0, 1.0);
    this.layer3Arena.setDepth(10);

    this.layer4Foreground = scene.add.graphics();
    this.layer4Foreground.setScrollFactor(1.22, 1.22);
    this.layer4Foreground.setDepth(35);

    this.lastBoilSeed = -1;
    this.destroyed = false;

    this.update(0);
  }

  /**
   * Redraws all parallax layers only when the quantized ~9fps boil tick advances
   * (or immediately if the viewport dimensions changed).
   */
  public update(timeMs: number): void {
    if (this.destroyed) {
      return;
    }

    const curW = this.scene.scale.width > 0 ? this.scene.scale.width : 1280;
    const curH = this.scene.scale.height > 0 ? this.scene.scale.height : 720;
    const resized = Math.abs(curW - this.viewW) > 1 || Math.abs(curH - this.viewH) > 1;
    if (resized) {
      this.viewW = curW;
      this.viewH = curH;
      this.refScrollX = this.stageCenterX - this.viewW * 0.5;
      this.refScrollY = this.config.groundY - 75 - this.viewH * 0.5;
    }

    const boilSeed = SketchGraphics.getBoilSeed(timeMs, 9);
    if (!resized && boilSeed === this.lastBoilSeed) {
      return;
    }

    this.lastBoilSeed = boilSeed;
    this.renderLayer0Paper(boilSeed);
    this.renderLayer1Distant(boilSeed);
    this.renderLayer2Midground(boilSeed);
    this.renderLayer3Arena(boilSeed);
    this.renderLayer4Foreground(boilSeed);
  }

  /**
   * Releases all Phaser Graphics objects owned by the stage.
   */
  public destroy(): void {
    if (this.destroyed) {
      return;
    }
    this.destroyed = true;
    this.layer0Paper.destroy();
    this.layer1Distant.destroy();
    this.layer2Midground.destroy();
    this.layer3Arena.destroy();
    this.layer4Foreground.destroy();
  }

  private toLayerX(worldX: number, scrollFactor: number): number {
    return worldX - this.refScrollX * (1 - scrollFactor);
  }

  private toLayerY(worldY: number, scrollFactor: number): number {
    return worldY - this.refScrollY * (1 - scrollFactor);
  }

  /**
   * Layer 0 (scrollFactor 0.05, depth 0):
   * Warm college-ruled paper #f6f2e7, cyan horizontal ruled lines every 32px,
   * double red vertical margin line, 3 binder punch holes & spiral wire rings,
   * and subtle erased pencil smudges.
   */
  private renderLayer0Paper(boilSeed: number): void {
    const g = this.layer0Paper;
    g.clear();

    const f = 0.05;
    const left = Math.min(this.minX, this.toLayerX(this.stageCenterX - 4600, f));
    const right = Math.max(this.maxX, this.toLayerX(this.stageCenterX + 4600, f));
    const top = Math.min(this.minY, this.toLayerY(this.config.groundY - 3000, f));
    const bottom = Math.max(this.maxY, this.toLayerY(this.config.groundY + 3000, f));

    // Warm college-ruled paper fill spanning full bounds
    g.fillStyle(COLOR_PAPER, 1);
    g.fillRect(left, top, right - left, bottom - top);

    // Subtle erased graphite smudges where homework was rubbed out
    const smudgeSpots: ReadonlyArray<readonly [number, number, number, number]> = [
      [-320, -280, 110, 26],
      [210, -210, 130, 32],
      [-80, -90, 150, 28],
      [390, -110, 95, 24],
      [-430, 40, 105, 22],
      [140, 75, 125, 25],
    ];
    for (let i = 0; i < smudgeSpots.length; i++) {
      const [ox, oy, rx, ry] = smudgeSpots[i];
      const sx = this.toLayerX(this.stageCenterX + ox, f);
      const sy = this.toLayerY(this.config.groundY + oy, f);
      g.fillStyle(COLOR_SMUDGE, 0.065);
      g.fillEllipse(sx, sy, rx * 2, ry * 2);
      g.fillStyle(COLOR_PAPER_SHADOW, 0.25);
      g.fillEllipse(sx + 14, sy - 4, rx * 1.4, ry * 1.3);
    }

    // Cyan horizontal ruled lines every 32px (batched in single path for minimal CPU)
    const anchorRuleY = this.toLayerY(this.config.groundY, f);
    const firstRuleIdx = Math.floor((top - anchorRuleY) / 32);
    const lastRuleIdx = Math.ceil((bottom - anchorRuleY) / 32);

    g.lineStyle(1.15, COLOR_CYAN_RULE, 0.42);
    g.beginPath();
    for (let idx = firstRuleIdx; idx <= lastRuleIdx; idx++) {
      const ry = anchorRuleY + idx * 32;
      g.moveTo(left, ry);
      g.lineTo(right, ry);
    }
    g.strokePath();

    // Double red left vertical margin line (frames left page edge on desktop & mobile)
    const marginOffset = Math.min(500, Math.max(145, this.viewW * 0.39));
    const marginX = this.toLayerX(this.stageCenterX - marginOffset, f);
    g.lineStyle(1.4, COLOR_RED_MARGIN, 0.54);
    g.beginPath();
    g.moveTo(marginX, top);
    g.lineTo(marginX, bottom);
    g.moveTo(marginX + 6, top);
    g.lineTo(marginX + 6, bottom);
    g.strokePath();

    // Faint binding gutter tint to the left of the punch holes
    const bindingEdgeX = marginX - 96;
    g.fillStyle(COLOR_PAPER_SHADOW, 0.34);
    g.fillRect(bindingEdgeX - 24, top, 24, bottom - top);

    // 3 classic binder punch holes vertically aligned in the left margin
    const holeX = marginX - 48;
    const holeOffsets: readonly number[] = [-390, -130, 130];
    for (let i = 0; i < holeOffsets.length; i++) {
      const hy = this.toLayerY(this.config.groundY + holeOffsets[i], f);
      // Reinforcement ring
      g.fillStyle(0xede7d8, 0.9);
      g.fillCircle(holeX, hy, 22);
      // Punched hole interior
      g.fillStyle(COLOR_BINDER_HOLE, 0.95);
      g.fillCircle(holeX, hy, 13);
      // Inner shadow crescent
      g.fillStyle(0xb9b09c, 0.55);
      g.fillCircle(holeX + 2, hy + 2, 11);
      g.fillStyle(COLOR_BINDER_HOLE, 0.95);
      g.fillCircle(holeX + 4, hy + 3, 10);

      SketchGraphics.sketchCircle(
        g,
        holeX,
        hy,
        13.5,
        COLOR_GRAPHITE_FAINT,
        1.1,
        boilSeed + 10 + i * 7.3,
        0.42,
      );
    }

    // Sketched spiral notebook wire rings running down the binding edge
    const spiralStart = Math.floor((top - anchorRuleY) / 44) * 44 + anchorRuleY;
    for (let sy = spiralStart; sy <= bottom; sy += 44) {
      if (Math.abs(sy - anchorRuleY) > 1350) {
        continue;
      }
      const ringSeed = boilSeed + Math.round(sy * 0.37);
      // Small square perforation hole
      g.fillStyle(0xc6beac, 0.85);
      g.fillRect(bindingEdgeX + 8, sy - 4, 8, 8);

      // Double-loop metallic spiral wire ring
      SketchGraphics.sketchArc(
        g,
        bindingEdgeX - 4,
        sy,
        16,
        -Math.PI * 0.78,
        Math.PI * 0.78,
        COLOR_SPIRAL_WIRE,
        2.2,
        ringSeed,
        0.72,
      );
      SketchGraphics.sketchLine(
        g,
        bindingEdgeX - 18,
        sy - 5,
        bindingEdgeX + 12,
        sy - 2,
        COLOR_SPIRAL_WIRE,
        2.0,
        ringSeed + 3.1,
        0.76,
        false,
      );
      SketchGraphics.sketchLine(
        g,
        bindingEdgeX - 16,
        sy - 6.5,
        bindingEdgeX + 8,
        sy - 4,
        COLOR_SPIRAL_SHINE,
        1.0,
        ringSeed + 5.7,
        0.65,
        false,
      );
    }
  }

  /**
   * Layer 1 (scrollFactor 0.2, depth 2):
   * Faint graphite distant classroom/rooftop skyline doodles, sketched wall clock
   * stuck at 2:59, paper airplanes, clouds, and crossed-out algebra/geometry scribbles.
   */
  private renderLayer1Distant(boilSeed: number): void {
    const g = this.layer1Distant;
    g.clear();

    const f = 0.2;
    const baseSkyY = this.toLayerY(this.config.groundY - 40, f);
    const centerLX = this.toLayerX(this.stageCenterX, f);

    // Distant rooftop & schoolhouse skyline silhouette spanning wide horizontal range
    const buildingDefs: ReadonlyArray<readonly [number, number, number, string]> = [
      [-1550, 210, 155, 'flat'],
      [-1320, 180, 195, 'tower'],
      [-1120, 240, 145, 'gable'],
      [-860, 220, 215, 'school'],
      [-620, 190, 160, 'water'],
      [-410, 230, 175, 'flat'],
      [-160, 250, 150, 'gable'],
      [110, 215, 205, 'flat'],
      [350, 260, 165, 'school'],
      [630, 185, 220, 'water'],
      [840, 235, 155, 'flat'],
      [1100, 210, 190, 'gable'],
      [1340, 240, 165, 'tower'],
    ];

    for (let i = 0; i < buildingDefs.length; i++) {
      const [offsetX, w, h, style] = buildingDefs[i];
      const bx = centerLX + offsetX;
      const by = baseSkyY - h;
      const bSeed = boilSeed + 100 + i * 19.3;

      // Left, top, right building silhouette in faint graphite
      SketchGraphics.sketchLine(g, bx, baseSkyY, bx, by, COLOR_GRAPHITE_FAINT, 1.3, bSeed, 0.28, true);
      SketchGraphics.sketchLine(
        g,
        bx + w,
        by,
        bx + w,
        baseSkyY,
        COLOR_GRAPHITE_FAINT,
        1.3,
        bSeed + 2.1,
        0.28,
        true,
      );

      if (style === 'gable' || style === 'school') {
        const peakX = bx + w * 0.5;
        const peakY = by - 46;
        SketchGraphics.sketchLine(
          g,
          bx - 8,
          by,
          peakX,
          peakY,
          COLOR_GRAPHITE_FAINT,
          1.4,
          bSeed + 4.3,
          0.3,
          true,
        );
        SketchGraphics.sketchLine(
          g,
          peakX,
          peakY,
          bx + w + 8,
          by,
          COLOR_GRAPHITE_FAINT,
          1.4,
          bSeed + 6.7,
          0.3,
          true,
        );
        if (style === 'school' || i === 6) {
          // Schoolhouse / central rooftop flagpole + rippling cloth pennant
          const flagColor = i % 2 === 0 ? COLOR_BLUE_PEN : COLOR_RED_PEN;
          this.drawWavingPennant(
            g,
            peakX,
            peakY,
            58,
            40,
            17,
            flagColor,
            COLOR_GRAPHITE_FAINT,
            boilSeed,
            i * 1.35,
            bSeed + 8.1,
            0.36,
          );
        }
      } else {
        SketchGraphics.sketchLine(
          g,
          bx,
          by,
          bx + w,
          by,
          COLOR_GRAPHITE_FAINT,
          1.4,
          bSeed + 4.3,
          0.3,
          true,
        );
        if (style === 'water') {
          // Rooftop wooden water tower doodle
          const wx = bx + w * 0.5;
          SketchGraphics.sketchLine(g, wx - 18, by, wx - 12, by - 28, COLOR_GRAPHITE_FAINT, 1.1, bSeed + 11, 0.28, false);
          SketchGraphics.sketchLine(g, wx + 18, by, wx + 12, by - 28, COLOR_GRAPHITE_FAINT, 1.1, bSeed + 12, 0.28, false);
          SketchGraphics.sketchLine(g, wx - 15, by - 14, wx + 15, by - 14, COLOR_GRAPHITE_FAINT, 1.0, bSeed + 13, 0.25, false);
          SketchGraphics.sketchRect(g, wx - 22, by - 64, 44, 36, COLOR_GRAPHITE_FAINT, 1.2, bSeed + 14, 0.3, false);
          SketchGraphics.sketchPolyline(
            g,
            [
              { x: wx - 25, y: by - 64 },
              { x: wx, y: by - 82 },
              { x: wx + 25, y: by - 64 },
            ],
            COLOR_GRAPHITE_FAINT,
            1.2,
            bSeed + 16,
            0.3,
            false,
            false,
          );
        } else if (style === 'tower') {
          // Rooftop antenna
          const ax = bx + w * 0.65;
          SketchGraphics.sketchLine(g, ax, by, ax, by - 52, COLOR_GRAPHITE_FAINT, 1.1, bSeed + 11, 0.28, false);
          SketchGraphics.sketchLine(g, ax - 14, by - 38, ax + 14, by - 38, COLOR_GRAPHITE_FAINT, 1.0, bSeed + 12, 0.26, false);
          SketchGraphics.sketchLine(g, ax - 9, by - 47, ax + 9, by - 47, COLOR_GRAPHITE_FAINT, 1.0, bSeed + 13, 0.26, false);
        }
      }

      // Faint window grid doodles
      const cols = Math.max(2, Math.floor((w - 36) / 46));
      const rows = Math.min(4, Math.max(2, Math.floor((h - 40) / 42)));
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const wx = bx + 22 + c * 46;
          const wy = by + 22 + r * 38;
          SketchGraphics.sketchRect(
            g,
            wx,
            wy,
            20,
            22,
            COLOR_GRAPHITE_FAINT,
            0.95,
            bSeed + 30 + r * 7 + c * 3,
            0.2,
            false,
          );
        }
      }
    }

    // Sketched classroom wall clock stuck painfully at 2:59!
    const clockX = centerLX + 280;
    const clockY = this.toLayerY(this.config.groundY - 355, f);
    const clockR = 54;
    SketchGraphics.sketchCircle(g, clockX, clockY, clockR, COLOR_GRAPHITE_FAINT, 1.9, boilSeed + 401, 0.42);
    SketchGraphics.sketchCircle(g, clockX, clockY, clockR + 5, COLOR_GRAPHITE_FAINT, 1.1, boilSeed + 403, 0.28);

    // 12 hour ticks around clock face
    for (let tick = 0; tick < 12; tick++) {
      const ang = (tick * Math.PI) / 6 - Math.PI * 0.5;
      const inner = tick % 3 === 0 ? clockR - 12 : clockR - 7;
      SketchGraphics.sketchLine(
        g,
        clockX + Math.cos(ang) * inner,
        clockY + Math.sin(ang) * inner,
        clockX + Math.cos(ang) * (clockR - 2),
        clockY + Math.sin(ang) * (clockR - 2),
        COLOR_GRAPHITE_FAINT,
        tick % 3 === 0 ? 1.5 : 1.0,
        boilSeed + 410 + tick,
        0.38,
        false,
      );
    }

    // Clock numerals 12, 3, 6, 9
    this.drawSketchText(g, '12', clockX - 9, clockY - clockR + 15, 7, 10, COLOR_GRAPHITE_FAINT, 1.2, boilSeed + 430, 0.38);
    this.drawSketchText(g, '3', clockX + clockR - 21, clockY - 5, 7, 10, COLOR_GRAPHITE_FAINT, 1.2, boilSeed + 432, 0.38);
    this.drawSketchText(g, '6', clockX - 4, clockY + clockR - 24, 7, 10, COLOR_GRAPHITE_FAINT, 1.2, boilSeed + 434, 0.38);
    this.drawSketchText(g, '9', clockX - clockR + 14, clockY - 5, 7, 10, COLOR_GRAPHITE_FAINT, 1.2, boilSeed + 436, 0.38);

    // Hour hand just shy of 3 o'clock, minute hand stuck right at :59 (just left of 12)
    const hourAngle = -0.04;
    const minAngle = -Math.PI * 0.5 - 0.11;
    SketchGraphics.sketchLine(
      g,
      clockX,
      clockY,
      clockX + Math.cos(hourAngle) * (clockR * 0.52),
      clockY + Math.sin(hourAngle) * (clockR * 0.52),
      COLOR_MAIN_INK,
      2.3,
      boilSeed + 440,
      0.46,
      true,
    );
    SketchGraphics.sketchLine(
      g,
      clockX,
      clockY,
      clockX + Math.cos(minAngle) * (clockR * 0.78),
      clockY + Math.sin(minAngle) * (clockR * 0.78),
      COLOR_MAIN_INK,
      1.7,
      boilSeed + 442,
      0.46,
      true,
    );
    // Tiny quiver ticks & "2:59!" margin note beside clock
    SketchGraphics.sketchArc(
      g,
      clockX,
      clockY,
      clockR + 12,
      -Math.PI * 0.65,
      -Math.PI * 0.35,
      COLOR_RED_PEN,
      1.2,
      boilSeed + 445,
      0.34,
    );
    this.drawSketchText(
      g,
      '2:59!',
      clockX + clockR + 14,
      clockY - 12,
      8,
      12,
      COLOR_RED_PEN,
      1.25,
      boilSeed + 448,
      0.38,
    );
    this.drawSketchText(
      g,
      'BELL 3:00',
      clockX + clockR + 14,
      clockY + 6,
      6.5,
      9.5,
      COLOR_GRAPHITE_FAINT,
      1.05,
      boilSeed + 450,
      0.32,
    );

    // Sketched puffy notebook clouds gently drifting on high breeze
    const cloudCoords: ReadonlyArray<readonly [number, number, number]> = [
      [-1050, -390, 1.1],
      [-510, -415, 0.95],
      [-120, -365, 1.15],
      [620, -400, 1.05],
      [1080, -370, 0.9],
    ];
    for (let i = 0; i < cloudCoords.length; i++) {
      const [cxOff, cyOff, scale] = cloudCoords[i];
      const cloudDriftX =
        Math.sin(boilSeed * 0.09 + i * 1.75) * 26 + Math.cos(boilSeed * 0.045 + i * 2.3) * 14;
      const cloudDriftY = Math.sin(boilSeed * 0.16 + i * 1.3) * 4.5;
      this.drawDoodleCloud(
        g,
        centerLX + cxOff + cloudDriftX,
        this.toLayerY(this.config.groundY + cyOff, f) + cloudDriftY,
        scale,
        boilSeed + 500 + i * 17,
      );
    }

    // Gliding folded paper airplanes gently cruising & bobbing with dashed flight loop trails
    const airplaneDefs: ReadonlyArray<readonly [number, number, number, number]> = [
      [-260, -310, 0.16, 1.0],
      [95, -430, -0.22, 0.85],
      [740, -305, -0.88, 0.95],
    ];
    for (let i = 0; i < airplaneDefs.length; i++) {
      const [axOff, ayOff, baseAngle, scale] = airplaneDefs[i];
      const glideX = Math.sin(boilSeed * 0.24 + i * 2.15) * 28;
      const glideY = Math.sin(boilSeed * 0.38 + i * 1.45) * 11;
      const pitchBank = Math.cos(boilSeed * 0.38 + i * 1.45) * 0.085;
      this.drawPaperAirplane(
        g,
        centerLX + axOff + glideX,
        this.toLayerY(this.config.groundY + ayOff, f) + glideY,
        baseAngle + pitchBank,
        scale,
        boilSeed + 601 + i * 18,
      );
    }

    // Crossed-out algebra & geometry margin scribbles!
    const algX = centerLX - 435;
    const algY = this.toLayerY(this.config.groundY - 355, f);
    this.drawSketchText(g, '2X+7=19', algX, algY, 9, 13, COLOR_GRAPHITE_FAINT, 1.2, boilSeed + 701, 0.36);
    this.drawSketchText(g, '2X=12', algX + 8, algY + 21, 9, 13, COLOR_GRAPHITE_FAINT, 1.2, boilSeed + 705, 0.34);
    this.drawSketchText(g, 'X=6', algX + 16, algY + 42, 9, 13, COLOR_GRAPHITE_FAINT, 1.2, boilSeed + 709, 0.34);
    // Impatient diagonal scratch-out lines over the algebra homework
    for (let s = 0; s < 5; s++) {
      SketchGraphics.sketchLine(
        g,
        algX - 8,
        algY + s * 13,
        algX + 92,
        algY + 8 + s * 12,
        COLOR_GRAPHITE_FAINT,
        1.35,
        boilSeed + 720 + s * 3.1,
        0.38,
        false,
      );
    }

    // Crossed-out right-triangle geometry diagram & A²+B²=C² on right sky margin
    const geoX = centerLX + 485;
    const geoY = this.toLayerY(this.config.groundY - 330, f);
    SketchGraphics.sketchPolyline(
      g,
      [
        { x: geoX, y: geoY },
        { x: geoX, y: geoY - 54 },
        { x: geoX + 74, y: geoY },
      ],
      COLOR_GRAPHITE_FAINT,
      1.3,
      boilSeed + 750,
      0.35,
      true,
      false,
    );
    // Right-angle corner square
    SketchGraphics.sketchPolyline(
      g,
      [
        { x: geoX, y: geoY - 11 },
        { x: geoX + 11, y: geoY - 11 },
        { x: geoX + 11, y: geoY },
      ],
      COLOR_GRAPHITE_FAINT,
      1.0,
      boilSeed + 755,
      0.32,
      false,
      false,
    );
    this.drawSketchText(
      g,
      'A²+B²=C²',
      geoX - 6,
      geoY + 10,
      8.5,
      12,
      COLOR_GRAPHITE_FAINT,
      1.15,
      boilSeed + 760,
      0.35,
    );
    // Cross-out X over the geometry problem
    SketchGraphics.sketchLine(
      g,
      geoX - 12,
      geoY - 58,
      geoX + 96,
      geoY + 26,
      COLOR_RED_PEN,
      1.35,
      boilSeed + 770,
      0.32,
      false,
    );
    SketchGraphics.sketchLine(
      g,
      geoX + 92,
      geoY - 54,
      geoX - 10,
      geoY + 24,
      COLOR_RED_PEN,
      1.35,
      boilSeed + 773,
      0.32,
      false,
    );
  }

  /**
   * Layer 2 (scrollFactor 0.5, depth 5):
   * Midground sketched alley brick wall, chain-link fence, bleachers,
   * streetlamps, trashcans, and cross-hatched trees.
   */
  private renderLayer2Midground(boilSeed: number): void {
    const g = this.layer2Midground;
    g.clear();

    const f = 0.5;
    const horizonY = this.toLayerY(this.config.groundY, f);
    const centerLX = this.toLayerX(this.stageCenterX, f);

    // Faint midground base horizon line
    SketchGraphics.sketchLine(
      g,
      centerLX - 2200,
      horizonY,
      centerLX + 2200,
      horizonY,
      COLOR_MID_INK,
      1.4,
      boilSeed + 801,
      0.34,
      false,
    );

    // 1. Alley brick wall sections (left & right alley flanks)
    this.drawBrickWallSection(g, centerLX - 880, horizonY, 330, 138, boilSeed + 810);
    this.drawBrickWallSection(g, centerLX + 420, horizonY, 350, 132, boilSeed + 840);
    this.drawBrickWallSection(g, centerLX - 1580, horizonY, 310, 128, boilSeed + 870);

    // 2. Chain-link fence spans connecting the alley & schoolyard
    this.drawChainLinkFence(g, centerLX - 535, horizonY, 390, 124, boilSeed + 900);
    this.drawChainLinkFence(g, centerLX + 785, horizonY, 390, 124, boilSeed + 930);

    // 3. Stepped schoolyard bleachers in center-right midground with waving pennants
    this.drawBleachers(g, centerLX + 45, horizonY, 330, 136, boilSeed + 960, boilSeed, 0);
    this.drawBleachers(g, centerLX - 1235, horizonY, 310, 128, boilSeed + 990, boilSeed, 1);

    // 4. Streetlamps spaced along the alley & court
    const lampOffsets: readonly number[] = [-1270, -555, -75, 405, 815, 1240];
    for (let i = 0; i < lampOffsets.length; i++) {
      this.drawStreetlamp(
        g,
        centerLX + lampOffsets[i],
        horizonY,
        i % 2 === 0 ? 1 : -1,
        boilSeed + 1020 + i * 13,
      );
    }

    // 5. Ribbed metal alley trashcans
    this.drawTrashcan(g, centerLX - 575, horizonY, true, boilSeed + 1100);
    this.drawTrashcan(g, centerLX + 392, horizonY, false, boilSeed + 1120);
    this.drawTrashcan(g, centerLX + 758, horizonY, true, boilSeed + 1140);

    // 6. Cross-hatched notebook trees framing the schoolyard & alley with gentle wind sway
    const treeDefs: ReadonlyArray<readonly [number, number]> = [
      [-1320, 1.05],
      [-925, 1.12],
      [-115, 0.96],
      [795, 1.14],
      [1210, 1.02],
    ];
    for (let i = 0; i < treeDefs.length; i++) {
      const [txOff, scale] = treeDefs[i];
      this.drawCrossHatchedTree(
        g,
        centerLX + txOff,
        horizonY,
        scale,
        boilSeed + 1200 + i * 23,
        boilSeed,
        i,
      );
    }
  }

  /**
   * Layer 3 (scrollFactor 1.0, depth 10):
   * Bold double-inked ground line at config.groundY with diagonal cross-hatch shading,
   * distance tick marks, and sketched boundary barriers at worldLeft and worldRight
   * (stacked textbooks, vertical ruler barricade, and "MARGIN WALL!" doodle signs).
   */
  private renderLayer3Arena(boilSeed: number): void {
    const g = this.layer3Arena;
    g.clear();

    const groundY = this.config.groundY;
    const worldLeft = this.config.worldLeft;
    const worldRight = this.config.worldRight;

    // Subtle ballpoint ink wash band immediately beneath the ground line
    g.fillStyle(COLOR_PAPER_SHADOW, 0.55);
    g.fillRect(this.minX, groundY, this.maxX - this.minX, 18);

    // Outer ground extension beyond the arena walls so zoom 0.5 has continuous floor
    SketchGraphics.sketchLine(
      g,
      this.minX,
      groundY,
      worldLeft,
      groundY,
      COLOR_MAIN_INK,
      2.2,
      boilSeed + 1401,
      0.55,
      true,
    );
    SketchGraphics.sketchLine(
      g,
      worldRight,
      groundY,
      this.maxX,
      groundY,
      COLOR_MAIN_INK,
      2.2,
      boilSeed + 1405,
      0.55,
      true,
    );

    // Bold double-inked arena ground line across [worldLeft, worldRight] in crisp chunks
    const arenaWidth = Math.max(100, worldRight - worldLeft);
    const groundChunks = Math.max(2, Math.ceil(arenaWidth / 360));
    const chunkW = arenaWidth / groundChunks;
    for (let i = 0; i < groundChunks; i++) {
      const gx1 = worldLeft + i * chunkW;
      const gx2 = gx1 + chunkW;
      SketchGraphics.sketchLine(
        g,
        gx1,
        groundY,
        gx2,
        groundY,
        COLOR_MAIN_INK,
        3.5,
        boilSeed + 1410 + i * 5.3,
        0.94,
        true,
      );
      SketchGraphics.sketchLine(
        g,
        gx1,
        groundY + 4,
        gx2,
        groundY + 4,
        COLOR_BLUE_PEN,
        1.7,
        boilSeed + 1430 + i * 5.3,
        0.65,
        false,
      );
    }

    // Diagonal cross-hatch shading underneath groundY (batched for peak performance)
    const hatchLeft = Math.max(this.minX, worldLeft - 1400);
    const hatchRight = Math.min(this.maxX, worldRight + 1400);

    g.lineStyle(1.25, COLOR_MAIN_INK, 0.36);
    g.beginPath();
    for (let hx = hatchLeft; hx <= hatchRight; hx += 15) {
      const jx = SketchGraphics.jitter(boilSeed, hx * 0.13, 1.4);
      const depth = hx >= worldLeft && hx <= worldRight ? 26 : 16;
      g.moveTo(hx + jx, groundY + 2);
      g.lineTo(hx - depth * 0.65 + jx, groundY + depth);
    }
    g.strokePath();

    // Secondary counter-hatching near top 13px of ground plane
    g.lineStyle(1.0, COLOR_BLUE_PEN, 0.24);
    g.beginPath();
    for (let hx = hatchLeft; hx <= hatchRight; hx += 26) {
      const jx = SketchGraphics.jitter(boilSeed + 9, hx * 0.19, 1.2);
      g.moveTo(hx + jx, groundY + 2);
      g.lineTo(hx + 11 + jx, groundY + 14);
    }
    g.strokePath();

    // Arena distance tick marks & center-stage duel marker
    const centerArenaX = this.stageCenterX;
    for (let offset = 0; offset <= arenaWidth * 0.5 - 20; offset += 50) {
      const isMajor = offset % 100 === 0;
      const tickH = offset === 0 ? 18 : isMajor ? 12 : 7;
      const positions = offset === 0 ? [centerArenaX] : [centerArenaX - offset, centerArenaX + offset];

      for (let p = 0; p < positions.length; p++) {
        const tx = positions[p];
        SketchGraphics.sketchLine(
          g,
          tx,
          groundY - (offset === 0 ? 6 : 2),
          tx,
          groundY + tickH,
          offset === 0 ? COLOR_RED_PEN : COLOR_MAIN_INK,
          offset === 0 ? 2.4 : isMajor ? 1.8 : 1.1,
          boilSeed + 1500 + offset + p,
          offset === 0 ? 0.82 : 0.58,
          false,
        );
      }
    }

    // Center-stage chalk/ink ring marker at stageCenterX
    SketchGraphics.sketchArc(
      g,
      centerArenaX,
      groundY + 1,
      24,
      Math.PI * 1.06,
      Math.PI * 1.94,
      COLOR_RED_PEN,
      1.6,
      boilSeed + 1599,
      0.55,
    );

    // Sketched boundary barricades at config.worldLeft and config.worldRight
    this.drawBoundaryBarrier(g, worldLeft, groundY, 'left', boilSeed + 1610);
    this.drawBoundaryBarrier(g, worldRight, groundY, 'right', boilSeed + 1710);
  }

  /**
   * Layer 4 (scrollFactor 1.22, depth 35 in front of fighters):
   * Foreground parallax pen doodles strictly below groundY + 55 (foreground fence posts,
   * grass tufts, paperclips, and pencil shavings) scrolling faster than the main plane.
   */
  private renderLayer4Foreground(boilSeed: number): void {
    const g = this.layer4Foreground;
    g.clear();

    const f = 1.22;
    const fgTopY = this.toLayerY(this.config.groundY + 60, f);
    const centerLX = this.toLayerX(this.stageCenterX, f);
    const spanHalf = Math.max(2400, (this.config.worldRight - this.config.worldLeft) * 0.9 + 1200);

    const startX = centerLX - spanHalf;
    const endX = centerLX + spanHalf;

    // 1. Foreground fence posts & sagging wire cable below groundY + 62
    const postSpacing = 380;
    let prevPostX: number | null = null;
    let postIdx = 0;
    for (let px = startX; px <= endX; px += postSpacing) {
      const postTopY = fgTopY + 12 + (postIdx % 2) * 8;
      const postBottomY = fgTopY + 210;
      const pSeed = boilSeed + 1800 + postIdx * 11;

      // Wooden post silhouette fill so it reads with crisp cel foreground depth
      g.fillStyle(COLOR_PAPER_SHADOW, 0.72);
      g.fillRect(px - 8, postTopY, 16, postBottomY - postTopY);

      SketchGraphics.sketchLine(g, px - 8, postTopY, px - 8, postBottomY, COLOR_MAIN_INK, 2.4, pSeed, 0.78, true);
      SketchGraphics.sketchLine(g, px + 8, postTopY, px + 8, postBottomY, COLOR_MAIN_INK, 2.4, pSeed + 2, 0.78, true);
      // Angled post cap
      SketchGraphics.sketchPolyline(
        g,
        [
          { x: px - 10, y: postTopY + 2 },
          { x: px, y: postTopY - 8 },
          { x: px + 10, y: postTopY + 2 },
        ],
        COLOR_MAIN_INK,
        2.3,
        pSeed + 4,
        0.8,
        true,
        false,
      );

      // Wood grain lines
      SketchGraphics.sketchLine(
        g,
        px - 2,
        postTopY + 14,
        px - 3,
        postTopY + 115,
        COLOR_MAIN_INK,
        1.1,
        pSeed + 6,
        0.42,
        false,
      );

      // Sagging foreground wire between consecutive posts
      if (prevPostX !== null) {
        const midX = (prevPostX + px) * 0.5;
        const wireY = fgTopY + 26;
        SketchGraphics.sketchPolyline(
          g,
          [
            { x: prevPostX + 8, y: wireY - 4 },
            { x: midX, y: wireY + 15 },
            { x: px - 8, y: wireY - 4 },
          ],
          COLOR_MAIN_INK,
          1.6,
          pSeed + 8,
          0.56,
          false,
          true,
        );
      }

      prevPostX = px;
      postIdx++;
    }

    // 2. Energetic ink grass tufts along the lower foreground border (groundY + 62 .. + 96)
    let tuftIdx = 0;
    for (let gx = startX + 70; gx <= endX; gx += 165) {
      const gy = fgTopY + 30 + (tuftIdx % 3) * 9;
      this.drawGrassTuft(g, gx, gy, boilSeed + 1950 + tuftIdx * 7);
      tuftIdx++;
    }

    // 3. Bent-wire notebook paperclips resting on the lower margin (groundY + 95 .. + 140)
    let clipIdx = 0;
    for (let cx = startX + 190; cx <= endX; cx += 510) {
      const cy = fgTopY + 52 + (clipIdx % 2) * 24;
      const angle = (clipIdx % 2 === 0 ? 0.24 : -0.31) + (clipIdx % 3) * 0.08;
      this.drawPaperclip(g, cx, cy, angle, boilSeed + 2100 + clipIdx * 13);
      clipIdx++;
    }

    // 4. Scalloped pencil shavings & snapped graphite lead bits (groundY + 88 .. + 150)
    let shavingIdx = 0;
    for (let sx = startX + 340; sx <= endX; sx += 560) {
      const sy = fgTopY + 64 + (shavingIdx % 2) * 18;
      this.drawPencilShaving(g, sx, sy, boilSeed + 2250 + shavingIdx * 17);
      shavingIdx++;
    }
  }

  private drawDoodleCloud(
    g: Phaser.GameObjects.Graphics,
    cx: number,
    cy: number,
    scale: number,
    seed: number,
  ): void {
    const w = 52 * scale;
    SketchGraphics.sketchLine(
      g,
      cx - w,
      cy + 14 * scale,
      cx + w,
      cy + 14 * scale,
      COLOR_GRAPHITE_FAINT,
      1.3,
      seed,
      0.32,
      true,
    );
    SketchGraphics.sketchArc(
      g,
      cx - w * 0.58,
      cy + 2 * scale,
      20 * scale,
      Math.PI * 0.72,
      Math.PI * 1.85,
      COLOR_GRAPHITE_FAINT,
      1.3,
      seed + 2,
      0.32,
    );
    SketchGraphics.sketchArc(
      g,
      cx - w * 0.05,
      cy - 8 * scale,
      26 * scale,
      Math.PI * 0.95,
      Math.PI * 2.02,
      COLOR_GRAPHITE_FAINT,
      1.3,
      seed + 4,
      0.32,
    );
    SketchGraphics.sketchArc(
      g,
      cx + w * 0.55,
      cy + 3 * scale,
      19 * scale,
      Math.PI * 1.15,
      Math.PI * 2.28,
      COLOR_GRAPHITE_FAINT,
      1.3,
      seed + 6,
      0.32,
    );
  }

  private drawPaperAirplane(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    angle: number,
    scale: number,
    seed: number,
  ): void {
    const cos = Math.cos(angle) * scale;
    const sin = Math.sin(angle) * scale;
    const rot = (lx: number, ly: number): { x: number; y: number } => ({
      x: x + lx * cos - ly * sin,
      y: y + lx * sin + ly * cos,
    });

    const nose = rot(34, 0);
    const leftWing = rot(-24, -15);
    const rightWing = rot(-18, 14);
    const foldTop = rot(-19, -2);
    const keelBottom = rot(-14, 9);

    SketchGraphics.sketchPolyline(
      g,
      [leftWing, nose, rightWing, foldTop, leftWing],
      COLOR_BLUE_PEN,
      1.35,
      seed,
      0.42,
      false,
      true,
    );
    SketchGraphics.sketchLine(g, nose.x, nose.y, foldTop.x, foldTop.y, COLOR_BLUE_PEN, 1.15, seed + 5, 0.38, false);
    SketchGraphics.sketchLine(
      g,
      foldTop.x,
      foldTop.y,
      keelBottom.x,
      keelBottom.y,
      COLOR_BLUE_PEN,
      1.15,
      seed + 7,
      0.38,
      false,
    );
    SketchGraphics.sketchLine(
      g,
      keelBottom.x,
      keelBottom.y,
      nose.x,
      nose.y,
      COLOR_BLUE_PEN,
      1.05,
      seed + 9,
      0.34,
      false,
    );

    // Dashed flight loop trail behind the tail
    for (let d = 1; d <= 5; d++) {
      const p1 = rot(-28 - d * 18, Math.sin(d * 0.9) * 8);
      const p2 = rot(-37 - d * 18, Math.sin((d + 0.5) * 0.9) * 8);
      SketchGraphics.sketchLine(
        g,
        p1.x,
        p1.y,
        p2.x,
        p2.y,
        COLOR_GRAPHITE_FAINT,
        1.05,
        seed + 20 + d,
        0.3,
        false,
      );
    }
  }

  private drawBrickWallSection(
    g: Phaser.GameObjects.Graphics,
    x: number,
    groundY: number,
    width: number,
    height: number,
    seed: number,
  ): void {
    const topY = groundY - height;

    // Subtle paper tint fill so midground wall reads cleanly over distant skyline
    g.fillStyle(COLOR_PAPER_SHADOW, 0.36);
    g.fillRect(x, topY, width, height);

    // Wall cap coping ledge & side edges
    SketchGraphics.sketchRect(g, x - 4, topY - 7, width + 8, 7, COLOR_MID_INK, 1.5, seed, 0.48, true);
    SketchGraphics.sketchLine(g, x, topY, x, groundY, COLOR_MID_INK, 1.6, seed + 4, 0.48, true);
    SketchGraphics.sketchLine(
      g,
      x + width,
      topY,
      x + width,
      groundY,
      COLOR_MID_INK,
      1.6,
      seed + 6,
      0.48,
      true,
    );

    // Staggered brick courses (batched mortar lines for crispness & speed)
    const rowH = 18;
    const brickW = 38;
    const rows = Math.floor(height / rowH);

    g.lineStyle(1.05, COLOR_MID_INK, 0.32);
    g.beginPath();
    for (let r = 1; r < rows; r++) {
      const ry = topY + r * rowH + SketchGraphics.jitter(seed, r * 3.1, 0.9);
      g.moveTo(x + 2, ry);
      g.lineTo(x + width - 2, ry);
    }
    for (let r = 0; r < rows; r++) {
      const y0 = topY + r * rowH;
      const y1 = Math.min(groundY, y0 + rowH);
      const stagger = (r % 2) * (brickW * 0.5);
      for (let bx = x + brickW - stagger; bx < x + width - 4; bx += brickW) {
        if ((r * 7 + Math.round(bx)) % 3 === 0) {
          continue; // Leave natural weathered gaps like comic backgrounds
        }
        const jx = SketchGraphics.jitter(seed + r, bx * 0.2, 0.8);
        g.moveTo(bx + jx, y0 + 1);
        g.lineTo(bx + jx, y1 - 1);
      }
    }
    g.strokePath();

    // Small notebook star graffiti tag on the alley brick wall
    SketchGraphics.sketchBurst(
      g,
      x + width * 0.68,
      topY + height * 0.46,
      15,
      5,
      COLOR_MID_BLUE,
      1.2,
      seed + 31,
      0.38,
    );
  }

  private drawChainLinkFence(
    g: Phaser.GameObjects.Graphics,
    x: number,
    groundY: number,
    width: number,
    height: number,
    seed: number,
  ): void {
    const topY = groundY - height;

    // Top & mid horizontal pipe rails
    SketchGraphics.sketchLine(g, x, topY, x + width, topY, COLOR_MID_INK, 1.8, seed, 0.48, true);
    SketchGraphics.sketchLine(
      g,
      x,
      topY + height * 0.5,
      x + width,
      topY + height * 0.5,
      COLOR_MID_INK,
      1.1,
      seed + 2,
      0.34,
      false,
    );

    // Vertical support posts every ~130px
    const postCount = Math.max(2, Math.round(width / 130));
    const postStep = width / postCount;
    for (let i = 0; i <= postCount; i++) {
      const px = x + i * postStep;
      SketchGraphics.sketchLine(g, px, topY - 6, px, groundY, COLOR_MID_INK, 2.1, seed + 10 + i, 0.52, true);
    }

    // Criss-cross diamond chain-link wire mesh (batched single path)
    const spacing = 20;
    g.lineStyle(0.95, COLOR_MID_INK, 0.25);
    g.beginPath();

    // "/" diagonals clipped cleanly to [x, x + width] x [topY, groundY]
    for (let offset = -height; offset <= width; offset += spacing) {
      const xStart = Math.max(x, x + offset);
      const yStart = groundY - (xStart - (x + offset));
      const xEnd = Math.min(x + width, x + offset + height);
      const yEnd = groundY - (xEnd - (x + offset));
      if (xEnd > xStart && yStart >= topY && yEnd <= groundY) {
        g.moveTo(xStart, yStart);
        g.lineTo(xEnd, yEnd);
      }
    }

    // "\" diagonals clipped cleanly to [x, x + width] x [topY, groundY]
    for (let offset = 0; offset <= width + height; offset += spacing) {
      const xStart = Math.max(x, x + offset - height);
      const yStart = topY + (xStart - (x + offset - height));
      const xEnd = Math.min(x + width, x + offset);
      const yEnd = topY + (xEnd - (x + offset - height));
      if (xEnd > xStart && yStart >= topY && yEnd <= groundY) {
        g.moveTo(xStart, yStart);
        g.lineTo(xEnd, yEnd);
      }
    }

    g.strokePath();
  }

  private drawBleachers(
    g: Phaser.GameObjects.Graphics,
    x: number,
    groundY: number,
    width: number,
    height: number,
    seed: number,
    boilSeed: number,
    bleacherIndex: number,
  ): void {
    const tiers = 4;
    const tierStepY = height / tiers;

    // Vertical & diagonal steel under-frame struts
    const bays = 4;
    const bayW = width / bays;
    for (let b = 0; b <= bays; b++) {
      const bx = x + b * bayW;
      SketchGraphics.sketchLine(
        g,
        bx,
        groundY - height,
        bx,
        groundY,
        COLOR_MID_INK,
        1.5,
        seed + b * 3,
        0.42,
        false,
      );
      if (b < bays) {
        SketchGraphics.sketchLine(
          g,
          bx,
          groundY,
          bx + bayW,
          groundY - height * 0.72,
          COLOR_MID_INK,
          1.1,
          seed + 20 + b,
          0.3,
          false,
        );
      }
    }

    // Horizontal bench planks for each bleacher tier
    for (let t = 1; t <= tiers; t++) {
      const ty = groundY - t * tierStepY;
      const inset = (tiers - t) * 8;
      SketchGraphics.sketchRect(
        g,
        x + inset,
        ty,
        width - inset * 2,
        6,
        COLOR_MID_BLUE,
        1.45,
        seed + 40 + t * 5,
        0.48,
        true,
      );
    }

    // Top safety backrest guardrail
    const topRailY = groundY - height - 22;
    SketchGraphics.sketchLine(g, x, groundY - height, x, topRailY, COLOR_MID_INK, 1.6, seed + 70, 0.46, false);
    SketchGraphics.sketchLine(
      g,
      x + width,
      groundY - height,
      x + width,
      topRailY,
      COLOR_MID_INK,
      1.6,
      seed + 72,
      0.46,
      false,
    );
    SketchGraphics.sketchLine(g, x, topRailY, x + width, topRailY, COLOR_MID_INK, 1.6, seed + 74, 0.46, true);

    // Waving schoolyard team pennants mounted on bleacher corner flagpoles
    this.drawWavingPennant(
      g,
      x + 12,
      topRailY,
      54,
      46,
      18,
      COLOR_BLUE_PEN,
      COLOR_MID_INK,
      boilSeed,
      bleacherIndex * 2.1 + 0.4,
      seed + 85,
      0.52,
    );
    this.drawWavingPennant(
      g,
      x + width - 12,
      topRailY,
      54,
      46,
      18,
      COLOR_RED_PEN,
      COLOR_MID_INK,
      boilSeed,
      bleacherIndex * 2.1 + 1.85,
      seed + 105,
      0.52,
    );
  }

  /**
   * Draws a flagpole with finial ball and a multi-segment cloth pennant whose
   * top and bottom edges ripple smoothly across quantized boil ticks.
   */
  private drawWavingPennant(
    g: Phaser.GameObjects.Graphics,
    poleX: number,
    poleBaseY: number,
    poleHeight: number,
    flagLength: number,
    flagHeight: number,
    clothColor: number,
    poleColor: number,
    boilSeed: number,
    phaseOffset: number,
    seed: number,
    alpha: number,
  ): void {
    const poleTopY = poleBaseY - poleHeight;
    const poleBend = Math.sin(boilSeed * 0.45 + phaseOffset) * 1.6;
    const topX = poleX + poleBend;

    // Flagpole & finial knob
    SketchGraphics.sketchLine(
      g,
      poleX,
      poleBaseY,
      topX,
      poleTopY,
      poleColor,
      1.5,
      seed,
      alpha,
      false,
    );
    SketchGraphics.sketchCircle(
      g,
      topX,
      poleTopY - 2.5,
      2.4,
      poleColor,
      1.1,
      seed + 2.1,
      alpha,
    );

    // Multi-segment rippling cloth pennant
    const segments = 6;
    const hoistTopY = poleTopY + 2;
    const topEdge: Array<{ x: number; y: number }> = [];
    const bottomEdge: Array<{ x: number; y: number }> = [];

    for (let i = 0; i <= segments; i++) {
      const t = i / segments;
      // Travelling wave down the cloth from hoist (t = 0, pinned) to fluttering tip (t = 1)
      const waveY =
        Math.sin(boilSeed * 0.65 - t * 2.9 + phaseOffset) * (5.6 * t) +
        Math.sin(boilSeed * 0.32 + phaseOffset * 1.5) * (2.2 * t);
      const flutterShorten = Math.abs(Math.cos(boilSeed * 0.65 - t * 2.4 + phaseOffset)) * (2.5 * t);
      const px = topX + t * flagLength - flutterShorten;
      const halfSpan = flagHeight * 0.5 * (1 - t * 0.86);
      const centerY = hoistTopY + flagHeight * 0.5 + waveY;

      topEdge.push({ x: px, y: centerY - halfSpan });
      bottomEdge.push({ x: px, y: centerY + halfSpan });
    }

    // Soft translucent ink wash inside the waving cloth
    g.fillStyle(clothColor, alpha * 0.22);
    g.beginPath();
    g.moveTo(topEdge[0].x, topEdge[0].y);
    for (let i = 1; i <= segments; i++) {
      g.lineTo(topEdge[i].x, topEdge[i].y);
    }
    for (let i = segments; i >= 0; i--) {
      g.lineTo(bottomEdge[i].x, bottomEdge[i].y);
    }
    g.closePath();
    g.fillPath();

    // Hand-sketched rippling cloth outline
    SketchGraphics.sketchPolyline(g, topEdge, clothColor, 1.4, seed + 5.3, alpha, false, false);
    SketchGraphics.sketchPolyline(g, bottomEdge, clothColor, 1.4, seed + 13.7, alpha, false, false);
    SketchGraphics.sketchLine(
      g,
      topEdge[0].x,
      topEdge[0].y,
      bottomEdge[0].x,
      bottomEdge[0].y,
      clothColor,
      1.4,
      seed + 21.1,
      alpha,
      false,
    );

    // Subtle interior cloth fold ripple stroke
    const creaseA = Math.floor(segments * 0.33);
    const creaseB = Math.floor(segments * 0.67);
    SketchGraphics.sketchLine(
      g,
      topEdge[creaseA].x,
      (topEdge[creaseA].y + bottomEdge[creaseA].y) * 0.5,
      topEdge[creaseB].x,
      (topEdge[creaseB].y + bottomEdge[creaseB].y) * 0.5,
      clothColor,
      0.95,
      seed + 27.9,
      alpha * 0.65,
      false,
    );
  }

  private drawStreetlamp(
    g: Phaser.GameObjects.Graphics,
    x: number,
    groundY: number,
    armDir: 1 | -1,
    seed: number,
  ): void {
    const poleH = 215;
    const topY = groundY - poleH;

    // Cast-iron base pedestal
    SketchGraphics.sketchRect(g, x - 9, groundY - 18, 18, 18, COLOR_MID_INK, 1.5, seed, 0.48, false);

    // Tall vertical pole
    SketchGraphics.sketchLine(g, x, groundY - 18, x, topY + 24, COLOR_MID_INK, 2.2, seed + 3, 0.5, true);

    // Curved gooseneck arm & lamp hood
    const lampX = x + armDir * 38;
    const lampY = topY + 14;
    SketchGraphics.sketchPolyline(
      g,
      [
        { x, y: topY + 28 },
        { x: x + armDir * 10, y: topY },
        { x: x + armDir * 28, y: topY - 2 },
        { x: lampX, y: lampY - 4 },
      ],
      COLOR_MID_INK,
      1.9,
      seed + 7,
      0.5,
      false,
      true,
    );

    // Lamp shade dome & glowing bulb doodle rays
    SketchGraphics.sketchPolyline(
      g,
      [
        { x: lampX - 13, y: lampY + 4 },
        { x: lampX, y: lampY - 6 },
        { x: lampX + 13, y: lampY + 4 },
      ],
      COLOR_MID_INK,
      1.6,
      seed + 11,
      0.52,
      true,
      false,
    );
    SketchGraphics.sketchCircle(g, lampX, lampY + 7, 4.5, COLOR_MID_BLUE, 1.2, seed + 14, 0.45);

    // Faint dashed light cone rays
    for (let r = -1; r <= 1; r++) {
      SketchGraphics.sketchLine(
        g,
        lampX + r * 6,
        lampY + 14,
        lampX + r * 18,
        lampY + 44,
        COLOR_MID_BLUE,
        1.0,
        seed + 20 + r,
        0.26,
        false,
      );
    }
  }

  private drawTrashcan(
    g: Phaser.GameObjects.Graphics,
    x: number,
    groundY: number,
    tiltedLid: boolean,
    seed: number,
  ): void {
    const w = 34;
    const h = 46;
    const topY = groundY - h;

    g.fillStyle(COLOR_PAPER_SHADOW, 0.48);
    g.fillRect(x - w * 0.5 + 2, topY, w - 4, h);

    // Slightly tapered ribbed metal drum
    SketchGraphics.sketchPolyline(
      g,
      [
        { x: x - w * 0.5, y: topY },
        { x: x - w * 0.43, y: groundY },
        { x: x + w * 0.43, y: groundY },
        { x: x + w * 0.5, y: topY },
      ],
      COLOR_MID_INK,
      1.6,
      seed,
      0.5,
      true,
      true,
    );

    // Vertical corrugation ribs
    for (let rx = -10; rx <= 10; rx += 10) {
      SketchGraphics.sketchLine(
        g,
        x + rx,
        topY + 6,
        x + rx * 0.88,
        groundY - 4,
        COLOR_MID_INK,
        1.1,
        seed + 10 + rx,
        0.38,
        false,
      );
    }

    // Trashcan lid (slightly askew if tiltedLid)
    const lidAngle = tiltedLid ? -0.14 : 0.02;
    const lx1 = x - 20;
    const ly1 = topY - 3 - Math.sin(lidAngle) * 16;
    const lx2 = x + 20;
    const ly2 = topY - 3 + Math.sin(lidAngle) * 16;
    SketchGraphics.sketchLine(g, lx1, ly1, lx2, ly2, COLOR_MID_INK, 2.0, seed + 25, 0.52, true);
    SketchGraphics.sketchRect(g, x - 6, (ly1 + ly2) * 0.5 - 7, 12, 5, COLOR_MID_INK, 1.3, seed + 28, 0.48, false);

    // Crumpled homework ball lying next to the trashcan
    SketchGraphics.sketchCircle(g, x + 28, groundY - 6, 5.5, COLOR_MID_INK, 1.1, seed + 33, 0.42);
  }

  private drawCrossHatchedTree(
    g: Phaser.GameObjects.Graphics,
    x: number,
    groundY: number,
    scale: number,
    seed: number,
    boilSeed: number,
    treeIndex: number,
  ): void {
    const trunkH = 92 * scale;
    const canopyY = groundY - trunkH - 42 * scale;

    // Smooth wind sine wave driving canopy & branch sway across boil ticks
    const windOffset = Math.sin(boilSeed * 0.45 + treeIndex);
    const branchFlutter = Math.sin(boilSeed * 0.72 + treeIndex * 1.6);
    const midTrunkLean = windOffset * 1.8 * scale;
    const topTrunkLean = windOffset * 4.8 * scale;
    const branchSwayX = (windOffset * 8.5 + branchFlutter * 2.2) * scale;
    const branchTiltY = windOffset * 2.4 * scale;

    // Flared tree trunk & swaying V-branches
    SketchGraphics.sketchPolyline(
      g,
      [
        { x: x - 14 * scale, y: groundY },
        { x: x - 8 * scale + midTrunkLean, y: groundY - trunkH * 0.55 },
        { x: x - 10 * scale + topTrunkLean, y: groundY - trunkH },
      ],
      COLOR_MID_INK,
      1.9,
      seed,
      0.5,
      false,
      true,
    );
    SketchGraphics.sketchPolyline(
      g,
      [
        { x: x + 15 * scale, y: groundY },
        { x: x + 8 * scale + midTrunkLean, y: groundY - trunkH * 0.55 },
        { x: x + 11 * scale + topTrunkLean, y: groundY - trunkH },
      ],
      COLOR_MID_INK,
      1.9,
      seed + 4,
      0.5,
      false,
      true,
    );
    SketchGraphics.sketchLine(
      g,
      x - 3 * scale + midTrunkLean * 1.3,
      groundY - trunkH * 0.72,
      x - 26 * scale + branchSwayX,
      groundY - trunkH - 12 * scale - branchTiltY,
      COLOR_MID_INK,
      1.5,
      seed + 8,
      0.45,
      false,
    );
    SketchGraphics.sketchLine(
      g,
      x + 3 * scale + midTrunkLean * 1.35,
      groundY - trunkH * 0.75,
      x + 28 * scale + branchSwayX,
      groundY - trunkH - 14 * scale + branchTiltY,
      COLOR_MID_INK,
      1.5,
      seed + 10,
      0.45,
      false,
    );

    // Bark vertical hatch lines following gentle upper-trunk lean
    for (let b = -4; b <= 4; b += 4) {
      SketchGraphics.sketchLine(
        g,
        x + b * scale,
        groundY - 8,
        x + b * 0.7 * scale + topTrunkLean * 0.82,
        groundY - trunkH * 0.85,
        COLOR_MID_INK,
        1.0,
        seed + 14 + b,
        0.32,
        false,
      );
    }

    // Tri-lobed sketchy foliage canopy circles swaying smoothly in the breeze
    const lobes: ReadonlyArray<readonly [number, number, number]> = [
      [-34 * scale, 14 * scale, 36 * scale],
      [34 * scale, 16 * scale, 35 * scale],
      [0, -14 * scale, 44 * scale],
    ];
    for (let i = 0; i < lobes.length; i++) {
      const [ox, oy, r] = lobes[i];
      const lobeLag = Math.sin(boilSeed * 0.45 + treeIndex - i * 0.28);
      const lx = x + ox + (windOffset * 9.5 + lobeLag * 3.5) * scale;
      const ly = canopyY + oy + Math.abs(lobeLag) * 2.1 * scale;
      SketchGraphics.sketchCircle(g, lx, ly, r, COLOR_MID_INK, 1.7, seed + 25 + i * 7, 0.46);

      // Diagonal notebook cross-hatching shading the lower-right side of each canopy lobe
      g.lineStyle(1.0, COLOR_MID_BLUE, 0.25);
      g.beginPath();
      for (let h = -r * 0.65; h <= r * 0.75; h += 10) {
        const chord = Math.sqrt(Math.max(0, r * r - h * h)) * 0.78;
        g.moveTo(lx + h * 0.4 - chord * 0.5, ly + h * 0.5 + chord * 0.4);
        g.lineTo(lx + h * 0.4 + chord * 0.65, ly + h * 0.5 - chord * 0.35);
      }
      g.strokePath();
    }

    // Two tiny wind-tossed sketched leaves fluttering beside the canopy
    for (let lf = 0; lf < 2; lf++) {
      const leafPhase = boilSeed * 0.55 + treeIndex * 2.1 + lf * 2.4;
      const leafX = x + (46 + lf * 14 + Math.sin(leafPhase) * 12) * scale + windOffset * 11 * scale;
      const leafY = canopyY + (6 + lf * 18 + Math.cos(leafPhase * 0.85) * 8) * scale;
      SketchGraphics.sketchLine(
        g,
        leafX - 3.5 * scale,
        leafY - 1.5 * scale,
        leafX + 3.5 * scale,
        leafY + 2 * scale,
        COLOR_MID_INK,
        1.15,
        seed + 60 + lf * 5,
        0.38,
        false,
      );
    }
  }

  /**
   * Sketched boundary barricade at worldLeft or worldRight:
   * Stacked school textbooks + tall vertical drafting ruler + "MARGIN WALL!" warning sign.
   */
  private drawBoundaryBarrier(
    g: Phaser.GameObjects.Graphics,
    boundaryX: number,
    groundY: number,
    side: 'left' | 'right',
    seed: number,
  ): void {
    const outward = side === 'left' ? -1 : 1;

    // 1. Vertical wooden 12-inch school ruler barricade standing flush against boundaryX
    const rulerW = 26;
    const rulerH = 235;
    const rulerX = side === 'left' ? boundaryX - rulerW : boundaryX;
    const rulerTopY = groundY - rulerH;

    g.fillStyle(COLOR_RULER_FILL, 0.85);
    g.fillRect(rulerX, rulerTopY, rulerW, rulerH);
    SketchGraphics.sketchRect(g, rulerX, rulerTopY, rulerW, rulerH, COLOR_MAIN_INK, 2.3, seed, 0.88, true);

    // Punched hanging hole near top of ruler
    g.fillStyle(COLOR_PAPER, 1);
    g.fillCircle(rulerX + rulerW * 0.5, rulerTopY + 18, 4.5);
    SketchGraphics.sketchCircle(
      g,
      rulerX + rulerW * 0.5,
      rulerTopY + 18,
      4.5,
      COLOR_MAIN_INK,
      1.3,
      seed + 6,
      0.8,
    );

    // Ruler inch/cm graduation ticks along inner combat-facing edge
    const innerEdgeX = boundaryX;
    for (let ty = rulerTopY + 32; ty <= groundY - 8; ty += 12) {
      const isInch = (ty - rulerTopY) % 24 === 0;
      const tickLen = isInch ? 11 : 6;
      SketchGraphics.sketchLine(
        g,
        innerEdgeX,
        ty,
        innerEdgeX + outward * tickLen,
        ty,
        COLOR_MAIN_INK,
        isInch ? 1.5 : 1.0,
        seed + ty,
        0.72,
        false,
      );
    }

    // 2. Heavy stack of hardcover school textbooks bracing the ruler on the outer side
    const stackBaseX = side === 'left' ? rulerX - 96 : rulerX + rulerW;
    const books: ReadonlyArray<readonly [number, number, number, string]> = [
      [94, 30, COLOR_BOOK_BLUE, 'ALGEBRA'],
      [88, 28, COLOR_BOOK_RED, 'PHYSICS'],
      [84, 26, COLOR_BOOK_GREEN, 'KEEP IN!'],
      [78, 25, COLOR_BOOK_BLUE, 'ALGEBRA'],
    ];

    let curBookTop = groundY;
    for (let i = 0; i < books.length; i++) {
      const [bw, bh, fillCol, title] = books[i];
      curBookTop -= bh;
      const stagger = ((i % 2) * 5 - 2) * outward;
      const bx = side === 'left' ? rulerX - bw + stagger : rulerX + rulerW + stagger;

      g.fillStyle(fillCol, 0.88);
      g.fillRect(bx, curBookTop, bw, bh);
      SketchGraphics.sketchRect(g, bx, curBookTop, bw, bh, COLOR_MAIN_INK, 2.0, seed + 40 + i * 9, 0.86, true);

      // Spine binding bands & handwritten textbook label
      SketchGraphics.sketchLine(
        g,
        bx + 8,
        curBookTop,
        bx + 8,
        curBookTop + bh,
        COLOR_MAIN_INK,
        1.4,
        seed + 44 + i * 9,
        0.7,
        false,
      );
      SketchGraphics.sketchLine(
        g,
        bx + bw - 8,
        curBookTop,
        bx + bw - 8,
        curBookTop + bh,
        COLOR_MAIN_INK,
        1.4,
        seed + 46 + i * 9,
        0.7,
        false,
      );
      this.drawSketchText(
        g,
        title,
        bx + 15,
        curBookTop + bh * 0.5 - 4.5,
        6.2,
        9,
        COLOR_BLUE_PEN,
        1.2,
        seed + 48 + i * 9,
        0.78,
      );
    }

    // Diagonal pencil brace propping up the ruler barricade
    const braceFootX = side === 'left' ? stackBaseX - 16 : stackBaseX + 104;
    SketchGraphics.sketchLine(
      g,
      braceFootX,
      groundY,
      boundaryX + outward * (rulerW * 0.5),
      groundY - 165,
      COLOR_MAIN_INK,
      2.6,
      seed + 90,
      0.8,
      true,
    );

    // 3. Hand-lettered red-pen warning placard: "MARGIN WALL!" taped above the barricade
    const signW = 136;
    const signH = 48;
    const signX = side === 'left' ? boundaryX - signW - 6 : boundaryX + 6;
    const signY = rulerTopY - 58;

    // Sign post connecting placard to ruler
    SketchGraphics.sketchLine(
      g,
      rulerX + rulerW * 0.5,
      rulerTopY,
      rulerX + rulerW * 0.5,
      signY + signH,
      COLOR_MAIN_INK,
      2.2,
      seed + 100,
      0.82,
      true,
    );

    // Torn-note placard background & double-inked border
    g.fillStyle(0xfdf9ee, 0.94);
    g.fillRect(signX, signY, signW, signH);
    SketchGraphics.sketchRect(g, signX, signY, signW, signH, COLOR_RED_PEN, 2.2, seed + 105, 0.88, true);

    // Sketched masking tape strips on top corners
    SketchGraphics.sketchLine(
      g,
      signX - 6,
      signY + 8,
      signX + 14,
      signY - 6,
      COLOR_GRAPHITE_FAINT,
      3.0,
      seed + 111,
      0.45,
      false,
    );
    SketchGraphics.sketchLine(
      g,
      signX + signW - 14,
      signY - 6,
      signX + signW + 6,
      signY + 8,
      COLOR_GRAPHITE_FAINT,
      3.0,
      seed + 113,
      0.45,
      false,
    );

    // Bold hand-lettered "MARGIN" / "WALL!" text + inward bounce arrow
    this.drawSketchText(
      g,
      'MARGIN',
      signX + 18,
      signY + 7,
      11.5,
      14,
      COLOR_RED_PEN,
      1.75,
      seed + 120,
      0.9,
    );
    this.drawSketchText(
      g,
      'WALL!',
      signX + 26,
      signY + 26,
      12,
      14,
      COLOR_MAIN_INK,
      1.85,
      seed + 135,
      0.9,
    );

    // Caution arrow pointing back toward the fighting arena
    const arrowY = rulerTopY + 58;
    const arrowStart = boundaryX + outward * 22;
    const arrowTip = boundaryX - outward * 10;
    SketchGraphics.sketchLine(g, arrowStart, arrowY, arrowTip, arrowY, COLOR_RED_PEN, 2.2, seed + 150, 0.82, true);
    SketchGraphics.sketchPolyline(
      g,
      [
        { x: arrowTip + outward * 9, y: arrowY - 7 },
        { x: arrowTip, y: arrowY },
        { x: arrowTip + outward * 9, y: arrowY + 7 },
      ],
      COLOR_RED_PEN,
      2.2,
      seed + 153,
      0.82,
      false,
      false,
    );
  }

  private drawGrassTuft(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    seed: number,
  ): void {
    const blades: ReadonlyArray<readonly [number, number, number]> = [
      [-12, -16, -22],
      [-5, -24, -10],
      [1, -28, 3],
      [7, -22, 15],
      [13, -15, 24],
    ];
    for (let i = 0; i < blades.length; i++) {
      const [baseOff, tipY, tipX] = blades[i];
      SketchGraphics.sketchPolyline(
        g,
        [
          { x: x + baseOff * 0.4, y },
          { x: x + (baseOff + tipX) * 0.5, y: y + tipY * 0.55 },
          { x: x + tipX, y: y + tipY },
        ],
        COLOR_MAIN_INK,
        1.7,
        seed + i * 3.7,
        0.65,
        false,
        false,
      );
    }
  }

  private drawPaperclip(
    g: Phaser.GameObjects.Graphics,
    cx: number,
    cy: number,
    angle: number,
    seed: number,
  ): void {
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    const pt = (lx: number, ly: number): { x: number; y: number } => ({
      x: cx + lx * cos - ly * sin,
      y: cy + lx * sin + ly * cos,
    });

    // Authentic double-loop bent wire paperclip path
    const clipPoints = [
      pt(-16, -4),
      pt(20, -4),
      pt(26, -1),
      pt(26, 6),
      pt(20, 9),
      pt(-22, 9),
      pt(-28, 5),
      pt(-28, -5),
      pt(-22, -9),
      pt(12, -9),
      pt(16, -6),
      pt(16, 1),
      pt(11, 3),
      pt(-14, 3),
    ];

    SketchGraphics.sketchPolyline(g, clipPoints, COLOR_SPIRAL_WIRE, 2.1, seed, 0.78, false, true);
  }

  private drawPencilShaving(
    g: Phaser.GameObjects.Graphics,
    cx: number,
    cy: number,
    seed: number,
  ): void {
    // Scalloped wood shaving fan curl
    SketchGraphics.sketchArc(
      g,
      cx,
      cy,
      22,
      Math.PI * 1.05,
      Math.PI * 1.95,
      COLOR_MAIN_INK,
      1.7,
      seed,
      0.66,
    );
    SketchGraphics.sketchArc(
      g,
      cx,
      cy,
      7,
      Math.PI * 1.08,
      Math.PI * 1.92,
      COLOR_MAIN_INK,
      1.4,
      seed + 3,
      0.62,
    );
    SketchGraphics.sketchLine(
      g,
      cx - 21,
      cy - 3,
      cx - 7,
      cy - 1,
      COLOR_MAIN_INK,
      1.5,
      seed + 6,
      0.64,
      false,
    );
    SketchGraphics.sketchLine(
      g,
      cx + 7,
      cy - 1,
      cx + 21,
      cy - 3,
      COLOR_MAIN_INK,
      1.5,
      seed + 8,
      0.64,
      false,
    );
    // Dark graphite scalloped outer edge rim
    SketchGraphics.sketchArc(
      g,
      cx,
      cy,
      23.5,
      Math.PI * 1.1,
      Math.PI * 1.9,
      COLOR_BLUE_PEN,
      2.2,
      seed + 11,
      0.52,
    );

    // Tiny snapped pencil lead crumb nearby
    SketchGraphics.sketchLine(
      g,
      cx + 30,
      cy + 3,
      cx + 38,
      cy + 6,
      COLOR_MAIN_INK,
      2.3,
      seed + 15,
      0.7,
      false,
    );
  }

  /**
   * Renders hand-lettered notebook vector text using SketchGraphics strokes so
   * margin notes and warning signs boil in harmony with the rest of the artwork.
   */
  private drawSketchText(
    g: Phaser.GameObjects.Graphics,
    text: string,
    x: number,
    y: number,
    charW: number,
    charH: number,
    color: number,
    thickness: number,
    seed: number,
    alpha: number,
  ): void {
    const upper = text.toUpperCase();
    const advance = charW * 1.32;

    for (let i = 0; i < upper.length; i++) {
      const ch = upper[i];
      if (ch === ' ') {
        continue;
      }
      const strokes = GLYPH_STROKES[ch];
      if (!strokes) {
        continue;
      }
      const gx = x + i * advance;
      for (let s = 0; s < strokes.length; s++) {
        const [x1, y1, x2, y2] = strokes[s];
        SketchGraphics.sketchLine(
          g,
          gx + x1 * charW,
          y + y1 * charH,
          gx + x2 * charW,
          y + y2 * charH,
          color,
          thickness,
          seed + i * 11.3 + s * 3.7,
          alpha,
          false,
        );
      }
    }
  }
}
