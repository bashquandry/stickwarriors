import type Phaser from 'phaser';
import { SketchGraphics } from '../rendering/SketchGraphics';

const INK = 0x182030;
const PENCIL = 0x606670;
const RED = 0xc63636;
const PAPER = 0xfdf9ee;
const PAINT = 0x1d3f7a;

const POLE_BEHIND = 34;
const BOARD_IN = 34;
const RIM_ABOVE = 236;
const RIM_WIDTH = 46;

/** A basketball hoop at each end of the court, where fighters can't go any further. */
export function drawCourtEnds(g: Phaser.GameObjects.Graphics, left: number, right: number, groundY: number): void {
  drawHoop(g, left, groundY, 1);
  drawHoop(g, right, groundY, -1);
  // The painted lines, seen almost edge on
  const width = right - left;
  for (const share of [0.19, 0.3, 0.7, 0.81]) {
    const x = left + width * share;
    SketchGraphics.sketchLine(g, x + 7, groundY + 3, x - 7, groundY + 20, PAINT, 3.4, x, 0.5, false);
  }
}

/** @param inward The way to the middle of the court. */
function drawHoop(g: Phaser.GameObjects.Graphics, endX: number, groundY: number, inward: 1 | -1): void {
  const line = (x1: number, y1: number, x2: number, y2: number, color: number, width: number, alpha = 0.92): void =>
    SketchGraphics.sketchLine(
      g, endX + x1 * inward, groundY - y1, endX + x2 * inward, groundY - y2, color, width, endX + x1 + y1 * 0.7, alpha, false,
    );

  // The pole with its padding, and the arm that holds the board over the court
  line(-POLE_BEHIND - 5, 0, -POLE_BEHIND - 5, 292, INK, 2.6);
  line(-POLE_BEHIND + 5, 0, -POLE_BEHIND + 5, 286, INK, 2.6);
  line(-POLE_BEHIND - 5, 292, BOARD_IN, 312, INK, 2.6);
  line(-POLE_BEHIND + 5, 262, BOARD_IN, 268, INK, 2.2);
  const padX = endX + (-POLE_BEHIND - 12) * inward - (inward < 0 ? 24 : 0);
  g.fillStyle(PAINT, 0.24);
  g.fillRect(padX, groundY - 128, 24, 128);
  SketchGraphics.sketchRect(g, padX, groundY - 128, 24, 128, INK, 2.2, endX + 5, 0.9, false);
  for (const y of [40, 84]) {
    SketchGraphics.sketchLine(g, padX, groundY - y, padX + 24, groundY - y, INK, 1.3, y, 0.6, false);
  }

  // The board, turned a little so its face shows
  const board = [
    { x: endX + BOARD_IN * inward, y: groundY - 346 },
    { x: endX + (BOARD_IN + 24) * inward, y: groundY - 334 },
    { x: endX + (BOARD_IN + 24) * inward, y: groundY - 232 },
    { x: endX + BOARD_IN * inward, y: groundY - 240 },
  ];
  g.fillStyle(PAPER, 0.96);
  g.fillPoints(board, true);
  SketchGraphics.sketchPolyline(g, board, INK, 2.6, endX + 9, 0.94, true, false);
  const target = [
    { x: endX + (BOARD_IN + 7) * inward, y: groundY - 296 },
    { x: endX + (BOARD_IN + 18) * inward, y: groundY - 291 },
    { x: endX + (BOARD_IN + 18) * inward, y: groundY - 253 },
    { x: endX + (BOARD_IN + 7) * inward, y: groundY - 257 },
  ];
  SketchGraphics.sketchPolyline(g, target, RED, 1.9, endX + 11, 0.85, true, false);

  // The rim and its net
  const rimFrom = BOARD_IN + 26;
  const rimTo = rimFrom + RIM_WIDTH;
  line(BOARD_IN + 14, RIM_ABOVE + 10, rimFrom, RIM_ABOVE, RED, 3);
  g.lineStyle(3.2, RED, 0.95);
  g.strokeEllipse(endX + ((rimFrom + rimTo) / 2) * inward, groundY - RIM_ABOVE, RIM_WIDTH, 9);
  const at = (share: number, depth: number): readonly [number, number] => {
    const narrow = depth * 9;
    return [rimFrom + narrow + (RIM_WIDTH - narrow * 2) * share, RIM_ABOVE - 2 - depth * 42];
  };
  for (let row = 0; row < 3; row++) {
    for (let i = 0; i < 4; i++) {
      const [ax, ay] = at(i / 4, row / 3);
      const [bx, by] = at((i + 1) / 4, (row + 1) / 3);
      const [cx, cy] = at((i + 1) / 4, row / 3);
      const [dx, dy] = at(i / 4, (row + 1) / 3);
      line(ax, ay, bx, by, PENCIL, 1.2, 0.8);
      line(cx, cy, dx, dy, PENCIL, 1.2, 0.8);
    }
  }
}
