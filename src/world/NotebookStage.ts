import type Phaser from 'phaser';
import { SketchGraphics } from '../rendering/SketchGraphics';
import type { PlaceId } from '../data/places';
import type { StageConfig } from '../types';
import { drawCourtEnds } from './court';

// Plain warm paper & pen colors
const COLOR_PAPER = 0xf6f2e7;
const COLOR_PAPER_SHADOW = 0xe9e2d0;
const COLOR_GRAPHITE_FAINT = 0x606670;
const COLOR_MID_INK = 0x323f54;
const COLOR_MID_BLUE = 0x2b4570;
const COLOR_MAIN_INK = 0x182030;
const COLOR_BLUE_PEN = 0x1d3f7a;
const COLOR_RED_PEN = 0xc63636;

/** Outdoors away from the school, with only the far skyline behind. */
const SKYLINE_PLACES: readonly PlaceId[] = ['sidewalk', 'empty_lot', 'construction', 'junkyard', 'car_meet', 'rooftop'];

/**
 * Multi-layer parallax hand-drawn stage on plain paper.
 * Renders static hand-drawn layers once with seed 0 so every background element sits
 * completely still on the paper and moves exclusively via camera parallax scrolling.
 */
export class NotebookStage {
  private readonly scene: Phaser.Scene;
  private readonly config: StageConfig;
  private readonly place: PlaceId;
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

  private destroyed: boolean;

  public constructor(scene: Phaser.Scene, config: StageConfig, place: PlaceId = 'court') {
    this.scene = scene;
    this.place = place;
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

    this.destroyed = false;

    this.renderStaticLayers();
  }

  /**
   * Redraws the static parallax stage ONLY if the viewport dimensions changed on resize.
   */
  public update(_timeMs: number): void {
    if (this.destroyed) {
      return;
    }

    const curW = this.scene.scale.width > 0 ? this.scene.scale.width : 1280;
    const curH = this.scene.scale.height > 0 ? this.scene.scale.height : 720;
    const resized = Math.abs(curW - this.viewW) > 1 || Math.abs(curH - this.viewH) > 1;
    if (!resized) {
      return;
    }

    this.viewW = curW;
    this.viewH = curH;
    this.refScrollX = this.stageCenterX - this.viewW * 0.5;
    this.refScrollY = this.config.groundY - 75 - this.viewH * 0.5;

    this.renderStaticLayers();
  }

  private renderStaticLayers(): void {
    const staticSeed = 0;
    this.renderLayer0Paper();
    // Indoors the walls hide everything further away
    const isAtSchool = this.place === 'court' || this.place === 'bus_stop';
    if (isAtSchool || SKYLINE_PLACES.includes(this.place)) {
      this.renderLayer1Distant(staticSeed);
    }
    if (isAtSchool) {
      this.renderLayer2Midground(staticSeed);
    }
    this.renderLayer3Arena(staticSeed);
    this.renderLayer4Foreground();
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
   * Plain warm paper #f6f2e7.
   */
  private renderLayer0Paper(): void {
    const g = this.layer0Paper;
    g.clear();

    const f = 0.05;
    const left = Math.min(this.minX, this.toLayerX(this.stageCenterX - 4600, f));
    const right = Math.max(this.maxX, this.toLayerX(this.stageCenterX + 4600, f));
    const top = Math.min(this.minY, this.toLayerY(this.config.groundY - 3000, f));
    const bottom = Math.max(this.maxY, this.toLayerY(this.config.groundY + 3000, f));

    // Warm paper fill spanning full bounds
    g.fillStyle(COLOR_PAPER, 1);
    g.fillRect(left, top, right - left, bottom - top);
  }

  /**
   * Layer 1 (scrollFactor 0.2, depth 2):
   * Faint graphite skyline of school and town rooftops, with clouds.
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
          // Schoolhouse / central rooftop flagpole + static pennant doodle
          const flagColor = i % 2 === 0 ? COLOR_BLUE_PEN : COLOR_RED_PEN;
          this.drawPennant(
            g,
            peakX,
            peakY,
            58,
            40,
            17,
            flagColor,
            COLOR_GRAPHITE_FAINT,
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

    // Sketched puffy notebook clouds sitting statically on the page
    const cloudCoords: ReadonlyArray<readonly [number, number, number]> = [
      [-1050, -390, 1.1],
      [-510, -415, 0.95],
      [-120, -365, 1.15],
      [620, -400, 1.05],
      [1080, -370, 0.9],
    ];
    for (let i = 0; i < cloudCoords.length; i++) {
      const [cxOff, cyOff, scale] = cloudCoords[i];
      this.drawDoodleCloud(
        g,
        centerLX + cxOff,
        this.toLayerY(this.config.groundY + cyOff, f),
        scale,
        boilSeed + 500 + i * 17,
      );
    }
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

    // 3. Stepped schoolyard bleachers in center-right midground with static pennants
    this.drawBleachers(g, centerLX + 45, horizonY, 330, 136, boilSeed + 960);
    this.drawBleachers(g, centerLX - 1235, horizonY, 310, 128, boilSeed + 990);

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

    // 6. Static cross-hatched notebook trees framing the schoolyard & alley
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
      );
    }
  }

  /**
   * Layer 3 (scrollFactor 1.0, depth 10):
   * Bold double-inked ground line at config.groundY with a slim, subtle 22px diagonal
   * cross-hatch band, and on the court a basketball hoop at each end.
   */
  private renderLayer3Arena(boilSeed: number): void {
    const g = this.layer3Arena;
    g.clear();

    const groundY = this.config.groundY;
    const worldLeft = this.config.worldLeft;
    const worldRight = this.config.worldRight;

    // Slim, light ink wash band immediately beneath the ground line
    g.fillStyle(COLOR_PAPER_SHADOW, 0.28);
    g.fillRect(this.minX, groundY, this.maxX - this.minX, 14);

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

    // Slim, subtle 22px diagonal cross-hatch band right under config.groundY
    const hatchLeft = Math.max(this.minX, worldLeft - 1400);
    const hatchRight = Math.min(this.maxX, worldRight + 1400);

    g.lineStyle(1.05, COLOR_MAIN_INK, 0.22);
    g.beginPath();
    for (let hx = hatchLeft; hx <= hatchRight; hx += 18) {
      const jx = SketchGraphics.jitter(boilSeed, hx * 0.13, 0.6);
      const depth = hx >= worldLeft && hx <= worldRight ? 22 : 14;
      g.moveTo(hx + jx, groundY + 2);
      g.lineTo(hx - depth * 0.55 + jx, groundY + depth);
    }
    g.strokePath();

    // Very light secondary counter-hatching near top 12px of ground plane
    g.lineStyle(0.9, COLOR_BLUE_PEN, 0.16);
    g.beginPath();
    for (let hx = hatchLeft; hx <= hatchRight; hx += 30) {
      const jx = SketchGraphics.jitter(boilSeed + 9, hx * 0.19, 0.5);
      g.moveTo(hx + jx, groundY + 2);
      g.lineTo(hx + 9 + jx, groundY + 12);
    }
    g.strokePath();

    const centerArenaX = this.stageCenterX;
    if (this.place === 'court') {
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
      drawCourtEnds(g, worldLeft, worldRight, groundY);
    }
  }

  /**
   * Layer 4 (scrollFactor 1.22, depth 35):
   * Intentionally kept empty so the lower screen below groundY stays clean and uncluttered.
   */
  private renderLayer4Foreground(): void {
    this.layer4Foreground.clear();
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

    // Static hand-drawn schoolyard team pennants mounted on bleacher corner flagpoles
    this.drawPennant(
      g,
      x + 12,
      topRailY,
      54,
      44,
      17,
      COLOR_BLUE_PEN,
      COLOR_MID_INK,
      seed + 85,
      0.5,
    );
    this.drawPennant(
      g,
      x + width - 12,
      topRailY,
      54,
      44,
      17,
      COLOR_RED_PEN,
      COLOR_MID_INK,
      seed + 105,
      0.5,
    );
  }

  /**
   * Draws a static flagpole with finial ball and triangular schoolyard pennant doodle.
   */
  private drawPennant(
    g: Phaser.GameObjects.Graphics,
    poleX: number,
    poleBaseY: number,
    poleHeight: number,
    flagLength: number,
    flagHeight: number,
    clothColor: number,
    poleColor: number,
    seed: number,
    alpha: number,
  ): void {
    const poleTopY = poleBaseY - poleHeight;

    // Flagpole & finial knob
    SketchGraphics.sketchLine(
      g,
      poleX,
      poleBaseY,
      poleX,
      poleTopY,
      poleColor,
      1.5,
      seed,
      alpha,
      false,
    );
    SketchGraphics.sketchCircle(
      g,
      poleX,
      poleTopY - 2.5,
      2.4,
      poleColor,
      1.1,
      seed + 2.1,
      alpha,
    );

    const hoistTopY = poleTopY + 2;
    const hoistBottomY = hoistTopY + flagHeight;
    const tipX = poleX + flagLength;
    const tipY = hoistTopY + flagHeight * 0.52;

    // Soft translucent ink wash inside the pennant triangle
    g.fillStyle(clothColor, alpha * 0.2);
    g.beginPath();
    g.moveTo(poleX, hoistTopY);
    g.lineTo(tipX, tipY);
    g.lineTo(poleX, hoistBottomY);
    g.closePath();
    g.fillPath();

    // Clean hand-drawn pennant outline
    SketchGraphics.sketchPolyline(
      g,
      [
        { x: poleX, y: hoistTopY },
        { x: tipX, y: tipY },
        { x: poleX, y: hoistBottomY },
      ],
      clothColor,
      1.35,
      seed + 5.3,
      alpha,
      true,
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
  ): void {
    const trunkH = 92 * scale;
    const canopyY = groundY - trunkH - 42 * scale;

    // Static flared tree trunk & V-branches drawn cleanly on the paper
    SketchGraphics.sketchPolyline(
      g,
      [
        { x: x - 14 * scale, y: groundY },
        { x: x - 8 * scale, y: groundY - trunkH * 0.55 },
        { x: x - 10 * scale, y: groundY - trunkH },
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
        { x: x + 8 * scale, y: groundY - trunkH * 0.55 },
        { x: x + 11 * scale, y: groundY - trunkH },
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
      x - 3 * scale,
      groundY - trunkH * 0.72,
      x - 26 * scale,
      groundY - trunkH - 12 * scale,
      COLOR_MID_INK,
      1.5,
      seed + 8,
      0.45,
      false,
    );
    SketchGraphics.sketchLine(
      g,
      x + 3 * scale,
      groundY - trunkH * 0.75,
      x + 28 * scale,
      groundY - trunkH - 14 * scale,
      COLOR_MID_INK,
      1.5,
      seed + 10,
      0.45,
      false,
    );

    // Static vertical bark hatch lines
    for (let b = -4; b <= 4; b += 4) {
      SketchGraphics.sketchLine(
        g,
        x + b * scale,
        groundY - 8,
        x + b * 0.7 * scale,
        groundY - trunkH * 0.85,
        COLOR_MID_INK,
        1.0,
        seed + 14 + b,
        0.32,
        false,
      );
    }

    // Static tri-lobed sketchy foliage canopy circles
    const lobes: ReadonlyArray<readonly [number, number, number]> = [
      [-34 * scale, 14 * scale, 36 * scale],
      [34 * scale, 16 * scale, 35 * scale],
      [0, -14 * scale, 44 * scale],
    ];
    for (let i = 0; i < lobes.length; i++) {
      const [ox, oy, r] = lobes[i];
      const lx = x + ox;
      const ly = canopyY + oy;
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
  }
}
