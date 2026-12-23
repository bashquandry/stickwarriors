import type Phaser from 'phaser';

export interface SketchPoint {
  readonly x: number;
  readonly y: number;
}

/**
 * Procedural hand-drawn ballpoint-pen & graphite-pencil renderer for Phaser Graphics.
 * Produces calm, static, smooth hand-drawn curves without line-boil shimmer or squiggles.
 */
export class SketchGraphics {
  /**
   * Static seed helper (always returns 0 so lines never boil, shimmer, or wiggle over time).
   */
  public static getBoilSeed(_timeMs: number, _fps = 9): number {
    return 0;
  }

  /**
   * Deterministic high-avalanche hash mapping any numeric (seed, salt) pair to [0, 1).
   */
  public static hashUnit(seed: number, salt = 0): number {
    const combined = Math.floor(seed * 4096) + Math.imul(Math.floor(salt * 4096), 0x9e3779b1);
    let h = combined | 0;
    h ^= h >>> 16;
    h = Math.imul(h, 0x85ebca6b);
    h ^= h >>> 13;
    h = Math.imul(h, 0xc2b2ae35);
    h ^= h >>> 16;
    return (h >>> 0) / 4294967296;
  }

  /**
   * Deterministic signed jitter in [-amplitude, +amplitude].
   */
  public static jitter(seed: number, salt: number, amplitude: number): number {
    return (SketchGraphics.hashUnit(seed, salt) * 2 - 1) * amplitude;
  }

  /**
   * Draws a smooth hand-drawn ballpoint/graphite line between (x1, y1) and (x2, y2).
   * When doubleStroke is true (default), renders a clean secondary pen pass (<= 0.45px offset).
   */
  public static sketchLine(
    g: Phaser.GameObjects.Graphics,
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    color: number,
    thickness: number,
    seed: number,
    alpha = 1,
    doubleStroke = true,
  ): void {
    if (alpha <= 0 || thickness <= 0) {
      return;
    }

    const dx = x2 - x1;
    const dy = y2 - y1;
    const len = Math.hypot(dx, dy);

    if (len < 0.5) {
      g.fillStyle(color, alpha);
      g.fillCircle(x1, y1, Math.max(0.6, thickness * 0.5));
      return;
    }

    const ux = dx / len;
    const uy = dy / len;
    const nx = -uy;
    const ny = ux;

    const segments = Math.min(24, Math.max(6, Math.ceil(len / 20)));
    SketchGraphics.strokeJitteredSegment(
      g,
      x1,
      y1,
      x2,
      y2,
      ux,
      uy,
      nx,
      ny,
      len,
      segments,
      color,
      thickness,
      alpha,
      seed,
    );

    if (doubleStroke) {
      const normalOffset = SketchGraphics.jitter(
        seed,
        91.3,
        Math.min(0.45, 0.16 + thickness * 0.08),
      );
      const tangentShift = SketchGraphics.jitter(seed, 97.7, Math.min(0.45, len * 0.015));
      const secondThickness = Math.max(0.65, thickness * 0.62);
      const secondAlpha = alpha * 0.35;

      SketchGraphics.strokeJitteredSegment(
        g,
        x1 + nx * normalOffset + ux * tangentShift,
        y1 + ny * normalOffset + uy * tangentShift,
        x2 + nx * normalOffset * 0.75 - ux * tangentShift * 0.6,
        y2 + ny * normalOffset * 0.75 - uy * tangentShift * 0.6,
        ux,
        uy,
        nx,
        ny,
        len,
        segments,
        color,
        secondThickness,
        secondAlpha,
        seed + 53.17,
      );
    }
  }

  /**
   * Draws a smooth hand-sketched circle with subtle ~2.5% elliptical imperfection
   * and slight pen overlap, completely free of harmonic or vertex squiggles.
   */
  public static sketchCircle(
    g: Phaser.GameObjects.Graphics,
    cx: number,
    cy: number,
    radius: number,
    color: number,
    thickness: number,
    seed: number,
    alpha = 1,
  ): void {
    if (radius <= 0.5 || alpha <= 0 || thickness <= 0) {
      return;
    }

    const skewX = 1 + SketchGraphics.jitter(seed, 2.1, 0.025);
    const skewY = 1 + SketchGraphics.jitter(seed, 3.7, 0.025);
    const rx = radius * skewX;
    const ry = radius * skewY;

    const startAngle = -Math.PI * 0.66 + SketchGraphics.jitter(seed, 5.3, 0.22);
    const overshoot = 0.16 + SketchGraphics.hashUnit(seed, 7.9) * 0.18;
    const totalSweep = Math.PI * 2 + overshoot;
    const steps = Math.max(18, Math.min(32, Math.round(radius * 0.8 + 14)));

    const spiralDrift = SketchGraphics.jitter(seed, 17.3, Math.min(0.4, radius * 0.02));

    g.lineStyle(thickness, color, alpha);
    g.beginPath();

    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const angle = startAngle + t * totalSweep;
      const radialDrift = t * spiralDrift;

      const px = cx + Math.cos(angle) * (rx + radialDrift);
      const py = cy + Math.sin(angle) * (ry + radialDrift);

      if (i === 0) {
        g.moveTo(px, py);
      } else {
        g.lineTo(px, py);
      }
    }
    g.strokePath();

    // Clean, subtle secondary partial ballpoint re-trace (<= 0.4px offset, zero squiggles)
    const subStart = startAngle + 0.35 + SketchGraphics.hashUnit(seed, 61.1) * 0.7;
    const subSweep = Math.PI * (1.1 + SketchGraphics.hashUnit(seed, 63.7) * 0.3);
    const subSteps = Math.max(12, Math.round(steps * 0.6));
    const offsetR = SketchGraphics.jitter(seed, 67.3, Math.min(0.4, 0.15 + thickness * 0.1));

    g.lineStyle(Math.max(0.65, thickness * 0.6), color, alpha * 0.32);
    g.beginPath();
    for (let i = 0; i <= subSteps; i++) {
      const t = i / subSteps;
      const angle = subStart + t * subSweep;
      const px = cx + Math.cos(angle) * (rx + offsetR);
      const py = cy + Math.sin(angle) * (ry + offsetR);
      if (i === 0) {
        g.moveTo(px, py);
      } else {
        g.lineTo(px, py);
      }
    }
    g.strokePath();
  }

  /**
   * Draws a two-segment articulated stick limb from (x1, y1) through joint (jx, jy) to (x2, y2).
   */
  public static sketchLimb(
    g: Phaser.GameObjects.Graphics,
    x1: number,
    y1: number,
    jx: number,
    jy: number,
    x2: number,
    y2: number,
    color: number,
    thickness: number,
    seed: number,
    alpha = 1,
  ): void {
    if (alpha <= 0 || thickness <= 0) {
      return;
    }

    SketchGraphics.sketchLine(g, x1, y1, jx, jy, color, thickness, seed + 13.37, alpha, true);
    SketchGraphics.sketchLine(
      g,
      jx,
      jy,
      x2,
      y2,
      color,
      Math.max(0.9, thickness * 0.92),
      seed + 37.91,
      alpha,
      true,
    );

    // Subtle ballpoint ink pressure dot at joint intersection
    g.fillStyle(color, alpha * 0.72);
    g.fillCircle(
      jx + SketchGraphics.jitter(seed, 51.1, 0.35),
      jy + SketchGraphics.jitter(seed, 52.7, 0.35),
      Math.max(0.8, thickness * 0.46),
    );
  }

  /**
   * Draws a jagged comic-book impact star burst with radiating detached ink sparks.
   */
  public static sketchBurst(
    g: Phaser.GameObjects.Graphics,
    cx: number,
    cy: number,
    radius: number,
    rays: number,
    color: number,
    thickness: number,
    seed: number,
    alpha = 1,
  ): void {
    if (radius <= 0.5 || alpha <= 0 || thickness <= 0) {
      return;
    }

    const rayCount = Math.max(4, Math.min(24, Math.round(rays)));
    const totalVertices = rayCount * 2;
    const baseRotation = SketchGraphics.hashUnit(seed, 3.1) * Math.PI * 2;
    const angleStep = (Math.PI * 2) / totalVertices;

    const vertices: SketchPoint[] = [];
    for (let i = 0; i < totalVertices; i++) {
      const isOuter = i % 2 === 0;
      const angleJitter = SketchGraphics.jitter(seed, 10 + i * 2.13, angleStep * 0.28);
      const angle = baseRotation + i * angleStep + angleJitter;
      const rScale = isOuter
        ? 0.8 + SketchGraphics.hashUnit(seed, 40 + i * 1.91) * 0.42
        : 0.25 + SketchGraphics.hashUnit(seed, 80 + i * 1.77) * 0.22;
      const r = radius * rScale;
      vertices.push({
        x: cx + Math.cos(angle) * r,
        y: cy + Math.sin(angle) * r,
      });
    }

    // Primary jagged star outline
    g.lineStyle(thickness, color, alpha);
    g.beginPath();
    for (let i = 0; i <= totalVertices; i++) {
      const pt = vertices[i % totalVertices];
      if (i === 0) {
        g.moveTo(pt.x, pt.y);
      } else {
        g.lineTo(pt.x, pt.y);
      }
    }
    g.strokePath();

    // Secondary subtle comic ink pass (<= 0.45px offset)
    g.lineStyle(Math.max(0.65, thickness * 0.6), color, alpha * 0.35);
    g.beginPath();
    for (let i = 0; i <= totalVertices; i++) {
      const pt = vertices[i % totalVertices];
      const ox = pt.x + SketchGraphics.jitter(seed, 130 + i, 0.42);
      const oy = pt.y + SketchGraphics.jitter(seed, 170 + i, 0.42);
      if (i === 0) {
        g.moveTo(ox, oy);
      } else {
        g.lineTo(ox, oy);
      }
    }
    g.strokePath();

    // Detached flying ink spark dashes around outer spikes
    const sparkCount = Math.min(rayCount, 8);
    const sparkStride = Math.max(1, Math.floor(rayCount / sparkCount));
    for (let rIdx = 0; rIdx < rayCount; rIdx += sparkStride) {
      const tip = vertices[rIdx * 2];
      const dx = tip.x - cx;
      const dy = tip.y - cy;
      const tipDist = Math.hypot(dx, dy);
      if (tipDist < 0.5) {
        continue;
      }
      const ux = dx / tipDist;
      const uy = dy / tipDist;
      const innerStart = tipDist + radius * (0.08 + SketchGraphics.hashUnit(seed, 210 + rIdx) * 0.08);
      const outerEnd = innerStart + radius * (0.16 + SketchGraphics.hashUnit(seed, 240 + rIdx) * 0.22);

      SketchGraphics.sketchLine(
        g,
        cx + ux * innerStart,
        cy + uy * innerStart,
        cx + ux * outerEnd,
        cy + uy * outerEnd,
        color,
        Math.max(0.8, thickness * 0.72),
        seed + 300 + rIdx * 7.1,
        alpha * 0.85,
        false,
      );
    }
  }

  /**
   * Draws smooth hand-drawn arcs for clouds, notebook rings, and martial arts motion swooshes.
   */
  public static sketchArc(
    g: Phaser.GameObjects.Graphics,
    cx: number,
    cy: number,
    radius: number,
    startAngle: number,
    endAngle: number,
    color: number,
    thickness: number,
    seed: number,
    alpha = 1,
  ): void {
    if (radius <= 0.5 || alpha <= 0 || thickness <= 0) {
      return;
    }

    const sweep = endAngle - startAngle;
    if (Math.abs(sweep) < 0.01) {
      return;
    }

    const arcLength = Math.abs(sweep) * radius;
    const steps = Math.max(10, Math.min(32, Math.ceil(arcLength / 12)));
    const bowAmp = SketchGraphics.jitter(
      seed,
      4.7,
      Math.min(0.85, Math.max(0.2, radius * 0.015)),
    );

    // Primary smooth hand-drawn arc
    g.lineStyle(thickness, color, alpha);
    g.beginPath();
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const angle = startAngle + sweep * t;
      const rOffset = Math.sin(t * Math.PI) * bowAmp;
      const px = cx + Math.cos(angle) * (radius + rOffset);
      const py = cy + Math.sin(angle) * (radius + rOffset);
      if (i === 0) {
        g.moveTo(px, py);
      } else {
        g.lineTo(px, py);
      }
    }
    g.strokePath();

    // Inner trailing speed-line echo (smooth curve, zero per-vertex squiggle)
    const innerRadius = Math.max(1, radius * 0.88);
    const innerStart = startAngle + sweep * 0.14;
    const innerSweep = sweep * 0.78;
    const innerSteps = Math.max(8, Math.round(steps * 0.8));

    g.lineStyle(Math.max(0.65, thickness * 0.6), color, alpha * 0.36);
    g.beginPath();
    for (let i = 0; i <= innerSteps; i++) {
      const t = i / innerSteps;
      const angle = innerStart + innerSweep * t;
      const px = cx + Math.cos(angle) * innerRadius;
      const py = cy + Math.sin(angle) * innerRadius;
      if (i === 0) {
        g.moveTo(px, py);
      } else {
        g.lineTo(px, py);
      }
    }
    g.strokePath();

    // Outer leading feather streak (smooth curve, zero per-vertex squiggle)
    const outerRadius = radius * 1.05;
    const outerStart = startAngle + sweep * 0.34;
    const outerSweep = sweep * 0.6;
    const outerSteps = Math.max(6, Math.round(steps * 0.6));

    g.lineStyle(Math.max(0.6, thickness * 0.46), color, alpha * 0.26);
    g.beginPath();
    for (let i = 0; i <= outerSteps; i++) {
      const t = i / outerSteps;
      const angle = outerStart + outerSweep * t;
      const px = cx + Math.cos(angle) * outerRadius;
      const py = cy + Math.sin(angle) * outerRadius;
      if (i === 0) {
        g.moveTo(px, py);
      } else {
        g.lineTo(px, py);
      }
    }
    g.strokePath();
  }

  /**
   * Draws a hand-sketched rectangle with slight corner overshoots like notebook doodles.
   */
  public static sketchRect(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    width: number,
    height: number,
    color: number,
    thickness: number,
    seed: number,
    alpha = 1,
    doubleStroke = true,
  ): void {
    SketchGraphics.sketchLine(g, x, y, x + width, y, color, thickness, seed + 1.1, alpha, doubleStroke);
    SketchGraphics.sketchLine(
      g,
      x + width,
      y,
      x + width,
      y + height,
      color,
      thickness,
      seed + 2.3,
      alpha,
      doubleStroke,
    );
    SketchGraphics.sketchLine(
      g,
      x + width,
      y + height,
      x,
      y + height,
      color,
      thickness,
      seed + 3.7,
      alpha,
      doubleStroke,
    );
    SketchGraphics.sketchLine(g, x, y + height, x, y, color, thickness, seed + 5.1, alpha, doubleStroke);
  }

  /**
   * Draws a connected hand-sketched polyline or closed polygon.
   */
  public static sketchPolyline(
    g: Phaser.GameObjects.Graphics,
    points: ReadonlyArray<SketchPoint>,
    color: number,
    thickness: number,
    seed: number,
    alpha = 1,
    closed = false,
    doubleStroke = true,
  ): void {
    if (points.length < 2) {
      return;
    }
    for (let i = 0; i < points.length - 1; i++) {
      const a = points[i];
      const b = points[i + 1];
      SketchGraphics.sketchLine(
        g,
        a.x,
        a.y,
        b.x,
        b.y,
        color,
        thickness,
        seed + i * 6.17,
        alpha,
        doubleStroke,
      );
    }
    if (closed && points.length > 2) {
      const last = points[points.length - 1];
      const first = points[0];
      SketchGraphics.sketchLine(
        g,
        last.x,
        last.y,
        first.x,
        first.y,
        color,
        thickness,
        seed + points.length * 6.17,
        alpha,
        doubleStroke,
      );
    }
  }

  /**
   * Fills a rectangular region with clipped diagonal ballpoint/graphite hatch lines.
   */
  public static sketchHatchRect(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    width: number,
    height: number,
    spacing: number,
    color: number,
    thickness: number,
    seed: number,
    alpha = 0.3,
  ): void {
    if (width <= 1 || height <= 1 || alpha <= 0 || thickness <= 0) {
      return;
    }

    const step = Math.max(4, spacing);
    g.lineStyle(thickness, color, alpha);
    g.beginPath();

    let idx = 0;
    for (let offset = -height; offset <= width; offset += step) {
      const xStart = Math.max(x, x + offset);
      const yStart = y + height - (xStart - (x + offset));
      const xEnd = Math.min(x + width, x + offset + height);
      const yEnd = y + height - (xEnd - (x + offset));

      if (xEnd > xStart) {
        const j1 = SketchGraphics.jitter(seed, 11 + idx * 1.7, 0.4);
        const j2 = SketchGraphics.jitter(seed, 53 + idx * 2.3, 0.4);
        g.moveTo(xStart + j1, Math.min(y + height, Math.max(y, yStart)));
        g.lineTo(xEnd + j2, Math.min(y + height, Math.max(y, yEnd)));
      }
      idx++;
    }

    g.strokePath();
  }

  private static strokeJitteredSegment(
    g: Phaser.GameObjects.Graphics,
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    ux: number,
    uy: number,
    nx: number,
    ny: number,
    len: number,
    segments: number,
    color: number,
    thickness: number,
    alpha: number,
    seed: number,
  ): void {
    const overshootStart = Math.min(len * 0.04, 0.9) * SketchGraphics.hashUnit(seed, 1.3);
    const overshootEnd = Math.min(len * 0.04, 1.0) * SketchGraphics.hashUnit(seed, 2.9);

    const sx = x1 - ux * overshootStart;
    const sy = y1 - uy * overshootStart;
    const ex = x2 + ux * overshootEnd;
    const ey = y2 + uy * overshootEnd;

    const bowAmp = SketchGraphics.jitter(
      seed,
      4.1,
      Math.min(1.1, Math.max(0.25, len * 0.008)),
    );

    g.lineStyle(thickness, color, alpha);
    g.beginPath();

    for (let i = 0; i <= segments; i++) {
      const t = i / segments;
      const baseX = sx + (ex - sx) * t;
      const baseY = sy + (ey - sy) * t;

      const arch = Math.sin(t * Math.PI);
      const perpOffset = arch * bowAmp;

      const px = baseX + nx * perpOffset;
      const py = baseY + ny * perpOffset;

      if (i === 0) {
        g.moveTo(px, py);
      } else {
        g.lineTo(px, py);
      }
    }

    g.strokePath();
  }
}
