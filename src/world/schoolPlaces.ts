import type Phaser from 'phaser';
import type { PlaceId } from '../data/places';
import { SketchGraphics } from '../rendering/SketchGraphics';
import type { StageConfig } from '../types';

const PAPER = 0xf6f2e7;
const WHITE = 0xfdfbf4;
const INK = 0x1f2937;
const PENCIL = 0x6b7280;
const RED = 0xb91c1c;
const BLUE = 0x1d4ed8;
const AMBER = 0xb45309;
const GREEN = 0x047857;
const PURPLE = 0x7e22ce;
const YELLOW = 0xf7d36b;
const WOOD = 0xe6d1a4;
const METAL = 0xdfe3e6;
const GLASS = 0xbfd9ee;
const BOARD_GREEN = 0x8fb3a0;

/** In front of the page's own background, and behind everything that moves. */
const DEPTH = 8;
const CEILING = 352;
const FLOOR_DEPTH = 22;
/** How far the page goes on past the ends and above the ceiling, for when the camera zooms out. */
const BEYOND = 1600;
/** Paper laid over the finished drawing, so the fighters in front stand out. */
const FADE = 0.4;

/** Draws one place. Distances up from the floor are positive, so a pen can be read like a plan. */
class Pen {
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

  public shape(points: readonly (readonly [number, number])[], fill: number, color = INK, thickness = 2): void {
    const at = points.map(([x, up]) => ({ x, y: this.groundY - up }));
    this.g.fillStyle(fill, 1);
    this.g.fillPoints(at, true);
    SketchGraphics.sketchPolyline(this.g, at, color, thickness, points[0][0], 0.85, true, false);
  }

  public text(x: number, up: number, words: string, size: number, color: string, angle = 0): void {
    this.scene.add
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
  public animate(frames: readonly Phaser.GameObjects.Graphics[], everyMs: number): void {
    let shown = 0;
    const show = (): void => frames.forEach((frame, i) => frame.setVisible(i === shown));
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
}

const DRAWINGS: Readonly<Record<Exclude<PlaceId, 'court'>, (pen: Pen) => void>> = {
  bathroom: drawBathroom,
  hallway: drawHallway,
  bus_stop: drawBusStop,
  classroom: drawClassroom,
};

/** Draws a place over the plain page. The court is part of the page itself. The scene removes it. */
export function drawPlace(scene: Phaser.Scene, place: PlaceId, stage: StageConfig): void {
  if (place === 'court') {
    return;
  }
  const pen = new Pen(scene, stage);
  DRAWINGS[place](pen);
  pen.fade();
}

function drawBathroom(pen: Pen): void {
  const { left, right } = pen;
  pen.room(BLUE, 0.1, 45);
  // Tiles up to shoulder height
  const tiles = 168;
  pen.wash(left, 9, right - left, tiles - 9, GLASS, 0.3);
  for (let up = 41; up < tiles; up += 32) {
    pen.line(left, up, right, up, PENCIL, 1, 0.28);
  }
  for (let x = left + 36; x < right; x += 36) {
    pen.line(x, 9, x, tiles, PENCIL, 1, 0.22);
  }
  pen.line(left, tiles, right, tiles, BLUE, 4, 0.5);

  pen.door(-800, WOOD, 'EXIT');

  // Sinks under mirrors
  for (const x of [-620, -500, -380]) {
    pen.box(x - 38, 138, 76, 96, GLASS, INK, 2.4);
    pen.line(x - 24, 156, x + 4, 216, WHITE, 4, 0.9);
    pen.line(x - 6, 152, x + 20, 206, WHITE, 2.4, 0.9);
    pen.line(x, 88, x, 108, INK, 4);
    pen.line(x, 108, x + 13, 108, INK, 4);
    pen.line(x - 5, 64, x - 5, 30, INK, 2);
    pen.line(x - 5, 30, x + 8, 30, INK, 2);
    pen.shape([[x - 44, 90], [x + 44, 90], [x + 31, 62], [x - 31, 62]], WHITE, INK, 2.4);
  }
  // Paper towels
  pen.box(-292, 128, 44, 58, METAL, INK, 2);
  pen.shape([[-282, 130], [-258, 130], [-261, 108], [-279, 112]], WHITE, PENCIL, 1.6);

  // Urinals, with a panel between each
  for (const x of [-150, -50, 50, 150]) {
    pen.shape(
      [[x - 24, 128], [x + 24, 128], [x + 26, 62], [x + 15, 40], [x - 15, 40], [x - 26, 62]],
      WHITE, INK, 2.4,
    );
    pen.shape([[x - 15, 114], [x + 15, 114], [x + 16, 72], [x - 16, 72]], METAL, PENCIL, 1.6);
    pen.line(x, 128, x, 156, INK, 3.4);
    pen.circle(x, 148, 5, METAL, INK, 1.8);
    pen.circle(x, 78, 3, INK, INK, 1);
  }
  for (const x of [-200, -100, 0, 100, 200]) {
    pen.box(x - 3, 52, 6, 104, METAL, INK, 1.6);
  }

  // Stalls, open at the bottom, and one of them taken
  for (const [i, x] of [500, 620, 740].entries()) {
    pen.box(x - 60, 24, 120, 178, METAL, INK, 2.2);
    pen.box(x - 46, 30, 92, 160, WHITE, INK, 2);
    pen.circle(x + 34, 106, 4.5, i === 1 ? RED : GREEN, INK, 1.6);
    pen.line(x - 60, 0, x - 60, 26, INK, 3);
    pen.line(x + 60, 0, x + 60, 26, INK, 3);
  }
  for (const x of [608, 632]) {
    pen.line(x, 26, x, 5, INK, 3);
    pen.line(x - 2, 3, x + 11, 3, RED, 6);
  }
  pen.text(500, 130, 'OUT OF\nORDER', 17, '#b91c1c', -4);
  pen.text(736, 128, 'KO ♥', 18, '#6b7280', 9);

  // A high window over the urinals
  pen.box(-90, 210, 180, 50, GLASS, INK, 2.2);
  pen.line(-30, 210, -30, 260, INK, 2);
  pen.line(30, 210, 30, 260, INK, 2);
}

function drawLockers(pen: Pen, from: number, count: number, color: number): void {
  const width = 44;
  const height = 196;
  for (let i = 0; i < count; i++) {
    const x = from + i * width;
    pen.box(x, 9, width, height, PAPER, INK, 2);
    pen.wash(x + 1, 10, width - 2, height - 2, color, 0.2);
    for (const up of [170, 178, 186]) {
      pen.line(x + 11, up, x + width - 11, up, INK, 1.5, 0.65);
    }
    pen.line(x + width - 10, 98, x + width - 10, 114, INK, 3);
  }
  pen.line(from - 3, 9 + height, from + count * width + 3, 9 + height, INK, 3.4);
}

function drawHallway(pen: Pen): void {
  pen.room(AMBER, 0.1, 60);
  pen.line(pen.left, 222, pen.right, 222, BLUE, 2, 0.35);

  drawLockers(pen, -880, 8, BLUE);
  pen.door(-450, WOOD, '101');
  drawLockers(pen, -372, 6, RED);
  drawLockers(pen, 108, 6, BLUE);
  pen.door(450, WOOD, '102');
  drawLockers(pen, 528, 8, RED);

  // A notice board and a drinking fountain between the lockers
  pen.box(-88, 112, 176, 100, 0xe3c48f, INK, 2.6);
  const notices: readonly (readonly [number, number, number, number])[] = [
    [-76, 150, 44, 52], [-22, 128, 50, 72], [38, 158, 40, 44], [-72, 120, 38, 22],
  ];
  for (const [x, up, width, height] of notices) {
    pen.box(x, up, width, height, WHITE, PENCIL, 1.5);
    pen.circle(x + width / 2, up + height - 5, 2.6, RED, RED, 1);
  }
  pen.text(3, 168, 'PROM\nFRIDAY', 15, '#b91c1c');
  pen.text(-54, 176, 'CHESS\nCLUB', 12, '#1d4ed8');
  pen.text(58, 178, 'LOST\nCAT', 12, '#1f2937');
  pen.line(42, 120, 82, 146, PENCIL, 1.4);
  pen.shape([[-28, 84], [28, 84], [20, 58], [-20, 58]], METAL, INK, 2.2);
  pen.line(-12, 84, -12, 93, INK, 3);
  pen.line(-12, 93, -3, 95, INK, 3);
  pen.box(-14, 9, 28, 49, METAL, INK, 1.8);

  pen.clock(0, 252);
  pen.text(-250, 250, 'HOME OF THE WARRIORS', 26, '#1d4ed8');
  pen.text(270, 250, 'NO RUNNING', 22, '#b91c1c');
}

/** Students at the bus windows, in one of two poses. */
function drawStudents(pen: Pen, windows: readonly number[], pose: number): Phaser.GameObjects.Graphics {
  const g = pen.makeGraphics();
  const colors = [BLUE, RED, GREEN, PURPLE, AMBER, INK, RED, BLUE];
  windows.forEach((x, i) => {
    const isUp = (i + pose) % 2 === 0;
    const color = colors[i % colors.length];
    const head = isUp ? 173 : 167;
    const stroke = (x1: number, up1: number, x2: number, up2: number): void => pen.line(x1, up1, x2, up2, color, 3, 0.9, g);
    const y = pen.toY(head);
    g.fillStyle(WHITE, 1);
    g.fillCircle(x, y, 10);
    SketchGraphics.sketchCircle(g, x, y, 10, color, 2.6, i * 3 + 1, 0.95);
    g.fillStyle(color, 1);
    g.fillCircle(x - 3.5, y - 1, 1.4);
    g.fillCircle(x + 3.5, y - 1, 1.4);
    // Shouting
    g.fillEllipse(x, y + 5, isUp ? 6 : 4, isUp ? 5 : 2.5);
    stroke(x, head - 10, x, 139);
    if (i % 3 === 1) {
      // Hands round the mouth
      stroke(x, head - 15, x - 15, head - 17);
      stroke(x - 15, head - 17, x - 9, head - 5);
      stroke(x, head - 15, x + 15, head - 17);
      stroke(x + 15, head - 17, x + 9, head - 5);
    } else {
      const reach = isUp ? 13 : 2;
      stroke(x, head - 15, x - 16, head - 8);
      stroke(x - 16, head - 8, x - 19, head + reach);
      stroke(x, head - 15, x + 16, head - 8);
      stroke(x + 16, head - 8, x + 19, head + (isUp ? 4 : 11));
    }
    if (i % 4 === 2) {
      // A cap
      stroke(x - 10, head + 5, x + 16, head + 5);
    } else if (i % 4 === 3) {
      // Long hair
      stroke(x - 9, head + 5, x - 13, head - 12);
      stroke(x + 9, head + 5, x + 13, head - 12);
    }
  });
  return g;
}

function drawBusStop(pen: Pen): void {
  const { left, right } = pen;
  // The road behind, the curb and the sidewalk's slabs
  const width = right - left + BEYOND * 2;
  pen.wash(left - BEYOND, 0, width, 30, 0xd9d6cc);
  pen.line(left - BEYOND, 30, right + BEYOND, 30, PENCIL, 1.8, 0.7);
  pen.wash(left - BEYOND, 0, width, 9, PAPER);
  pen.line(left - BEYOND, 9, right + BEYOND, 9, INK, 2, 0.8);
  for (let x = left; x <= right; x += 120) {
    pen.line(x + 8, -3, x - 10, -FLOOR_DEPTH, INK, 1.5, 0.5);
  }

  // The bus: body, hood at the right, and stripes
  const back = -400;
  const front = 330;
  pen.shape(
    [[back, 36], [back, 206], [back + 16, 222], [front - 14, 222], [front, 206], [front + 8, 124], [front + 96, 116], [front + 106, 96], [front + 106, 36]],
    YELLOW, INK, 3,
  );
  for (const up of [60, 104, 112]) {
    pen.line(back + 4, up, front + 100, up, INK, up === 104 ? 3.4 : 2, 0.8);
  }
  pen.text(-90, 82, 'SCHOOL BUS', 32, '#1f2937');
  pen.box(front + 102, 34, 14, 16, METAL, INK, 2);
  pen.circle(front + 99, 82, 8, 0xfff4c2, INK, 2);
  pen.circle(back + 6, 76, 5, RED, INK, 1.8);
  for (const x of [back + 120, front - 20]) {
    pen.circle(x, 34, 31, 0x4b5563, INK, 3);
    pen.circle(x, 34, 14, METAL, INK, 2);
  }
  // The door, with its own glass
  pen.box(front - 104, 40, 50, 156, 0xf7d777, INK, 2.4);
  pen.box(front - 98, 116, 17, 72, GLASS, INK, 1.6);
  pen.box(front - 77, 116, 17, 72, GLASS, INK, 1.6);
  pen.line(front - 79, 40, front - 79, 196, INK, 2);
  // The windshield from the side
  pen.shape([[front - 42, 130], [front - 42, 200], [front - 12, 200], [front - 5, 130]], GLASS, INK, 2.2);

  const windows = Array.from({ length: 8 }, (_, i) => back + 47 + i * 69);
  for (const x of windows.slice(0, -1)) {
    pen.box(x - 30, 134, 60, 68, GLASS, INK, 2.4);
  }
  const seats = windows.slice(0, -1);
  pen.animate([0, 1].map((pose) => drawStudents(pen, seats, pose)), 320);

  // The shelter, whose bench is a real one
  const shelter = -650;
  pen.wash(shelter - 116, 14, 232, 176, GLASS, 0.35);
  pen.line(shelter - 116, 0, shelter - 116, 196, INK, 4);
  pen.line(shelter + 116, 0, shelter + 116, 196, INK, 4);
  pen.line(shelter, 14, shelter, 190, INK, 1.8, 0.6);
  pen.box(shelter - 132, 192, 264, 15, METAL, INK, 2.6);
  pen.line(shelter - 84, 70, shelter - 44, 160, WHITE, 5, 0.8);
  pen.box(shelter + 24, 92, 68, 84, WHITE, INK, 2);
  pen.text(shelter + 58, 134, 'HOMECOMING\nFIGHT\nNIGHT', 13, '#b91c1c');

  // The bus stop sign
  pen.line(500, 0, 500, 218, INK, 4);
  pen.box(472, 176, 56, 62, WHITE, BLUE, 3);
  pen.text(500, 207, 'BUS\nSTOP', 20, '#1d4ed8');

  // A hydrant, and a fence at each end
  pen.shape([[690, 9], [694, 42], [700, 50], [712, 50], [718, 42], [722, 9]], 0xe8a0a0, INK, 2.2);
  pen.line(684, 32, 728, 32, INK, 4);
  for (const [end, way] of [[left, -1], [right, 1]] as const) {
    pen.line(end, 0, end, 150, INK, 4.5);
    pen.circle(end, 155, 5, METAL, INK, 2);
    for (let i = 0; i < 9; i++) {
      pen.line(end + way * (18 + i * 22), 4, end + way * (18 + i * 22), 138, INK, 2, 0.7);
    }
    pen.line(end, 126, end + way * 210, 126, INK, 2.6);
    pen.line(end, 30, end + way * 210, 30, INK, 2.6);
  }
}

function drawClassroom(pen: Pen): void {
  pen.room(AMBER, 0.13, 75);

  // Windows on the left, looking out on trees
  for (const x of [-790, -630]) {
    pen.box(x - 66, 98, 132, 140, GLASS, INK, 2.8);
    pen.circle(x - 18, 132, 26, 0xbcd8c0, GREEN, 1.8, 0.6);
    pen.circle(x + 18, 124, 21, 0xbcd8c0, GREEN, 1.8, 0.6);
    pen.line(x, 98, x, 238, INK, 2.4);
    pen.line(x - 66, 170, x + 66, 170, INK, 2.4);
    pen.box(x - 72, 90, 144, 9, WHITE, INK, 2);
  }

  // Bookshelf
  pen.box(-530, 9, 120, 186, WOOD, INK, 2.6);
  const spines = [RED, BLUE, GREEN, AMBER, PURPLE, BLUE];
  for (let shelf = 0; shelf < 3; shelf++) {
    const up = 18 + shelf * 58;
    pen.wash(-522, up, 104, 48, 0xc9ad78, 0.7);
    for (let i = 0; i < 8; i++) {
      const height = 30 + ((i * 7 + shelf * 5) % 13);
      const x = -519 + i * 12;
      pen.wash(x, up, 10, height, spines[(i + shelf * 2) % spines.length], 0.4);
      pen.line(x, up, x, up + height, INK, 1.3, 0.7);
      pen.line(x, up + height, x + 10, up + height, INK, 1.3, 0.7);
    }
    pen.line(-530, up, -410, up, INK, 2.4);
  }
  pen.circle(-470, 214, 17, GLASS, INK, 2);
  pen.line(-482, 220, -458, 208, GREEN, 3, 0.7);
  pen.line(-470, 197, -470, 191, INK, 4);

  // The chalkboard
  pen.box(-262, 96, 524, 152, WOOD, INK, 3);
  pen.box(-252, 106, 504, 132, BOARD_GREEN, INK, 2);
  pen.text(-90, 196, 'DETENTION', 38, '#1f3b30', -2);
  pen.text(-92, 156, 'after school, no excuses', 21, '#1f3b30', -1);
  pen.text(172, 196, 'TEST\nTODAY!', 26, '#8f1d1d', 3);
  pen.line(98, 222, 98, 122, WHITE, 2, 0.6);
  pen.line(-250, 96, 250, 96, INK, 4);
  pen.box(40, 99, 30, 9, METAL, INK, 1.6);
  for (const x of [-60, -44]) {
    pen.line(x, 101, x + 11, 101, WHITE, 4, 1);
  }
  pen.clock(0, 271);

  // A flag, a poster and the door
  pen.line(306, 176, 344, 252, INK, 3);
  pen.shape([[342, 249], [392, 232], [380, 192], [324, 211]], 0xdbe6fb, BLUE, 2);
  pen.box(440, 116, 100, 122, WHITE, INK, 2.2);
  pen.text(490, 220, 'BE KIND', 19, '#b91c1c');
  pen.circle(490, 184, 15, null, INK, 2);
  pen.line(490, 169, 490, 142, INK, 2.6);
  pen.line(490, 160, 470, 172, INK, 2.6);
  pen.line(490, 160, 510, 172, INK, 2.6);
  pen.line(490, 142, 478, 124, INK, 2.6);
  pen.line(490, 142, 502, 124, INK, 2.6);
  pen.door(720, WOOD, '101');
}
