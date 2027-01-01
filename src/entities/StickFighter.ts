import type Phaser from 'phaser';
import type { AttackKind, AvatarAppearance, FightingStyle } from '../types';
import {
  ARM_DRAG,
  defaultAppearance,
  GRAPPLE_MOVES,
  GROUND_APPROACH_MS,
  GUARD,
  HOLD,
  isGroundMove,
  KICK_CATCH,
} from '../data/gameDesign';
import { guardPoseFor } from '../data/guards';
import { SketchGraphics } from '../rendering/SketchGraphics';
import { STYLES } from '../data/styles';
import { ATTACK_SPECS } from '../sim/attackSpecs';
import {
  BACKFLIP_DURATION_MS,
  GET_UP_MS,
  ROLL_DURATION_MS,
  type AfterimageListener,
  Fighter,
} from '../sim/Fighter';
import { clamp, lerp } from '../sim/math';
import { GET_UP_AT, GROUND_SEAT_PX } from '../sim/GrappleSystem';
import { THROW_PATHS, throwFlight } from '../sim/throwPaths';
import { crouchingGuard, STANDING_GUARDS, type GuardShape } from './guardPoses';

interface Vec2 {
  x: number;
  y: number;
}

/** Where the head of someone lying down is, relative to their feet, as it is lifted from 0 to 1. */
function fallenHead(lift: number): Vec2 {
  return { x: lerp(-49, -37, lift), y: lerp(-25, -59, lift) };
}

interface SkeletonJoints {
  head: Vec2;
  neck: Vec2;
  shoulder: Vec2;
  hip: Vec2;
  backElbow: Vec2;
  backHand: Vec2;
  frontElbow: Vec2;
  frontHand: Vec2;
  backKnee: Vec2;
  backFoot: Vec2;
  frontKnee: Vec2;
  frontFoot: Vec2;
}

interface GhostSnapshot {
  joints: SkeletonJoints;
  facing: 1 | -1;
  ageMs: number;
}

/** Time to bring a guard to the attack, and to put it back. */
const GUARD_RAISE_MS = 60;
const GUARD_SETTLE_MS = 110;

const GHOST_MAX_AGE_MS = 220;
/** How long a flowing fighter takes to go from one move's pose into the next one's. */
const POSE_BLEND_MS = 75;
const HEAD_RADIUS = 14;
/** Room for a standing fighter, from above the headgear to below the shadow. */
const PORTRAIT_HEIGHT = 170;
const UPPER_ARM_LEN = 29;
const FOREARM_LEN = 29;
const THIGH_LEN = 33;
const SHIN_LEN = 33;

/** Where the front foot waits between quick kicks, relative to the feet. */
const RAISED_FOOT: Vec2 = { x: 24, y: -44 };

const SPINNING_STRIKES: ReadonlySet<AttackKind> = new Set([
  'spinning_backhand',
  'spinning_elbow',
  'tornado_kick',
  'back_kick',
  'hook_kick',
  'flying_spin_kick',
  'crescent_kick',
  'compass_kick',
  'crane_wing',
  'donkey_kick',
  'jump_back_kick',
  'wheel_kick',
  'spin_axe_kick',
  'spin_sweep',
  'spin_low_kick',
]);

/** Where the hands and shoulders of kung fu's strikes travel on to once the strike has landed. */
const FOLLOW_THROUGH: Partial<Record<AttackKind, { front: Vec2; back: Vec2; lean: number }>> = {
  bow_punch: { front: { x: -10, y: 34 }, back: { x: 6, y: -44 }, lean: 5 },
  cannon_fist: { front: { x: -26, y: -22 }, back: { x: -18, y: 26 }, lean: -5 },
  tiger_claw: { front: { x: -20, y: 62 }, back: { x: -10, y: -40 }, lean: 6 },
  crane_beak: { front: { x: -16, y: -34 }, back: { x: -16, y: 30 }, lean: -3 },
  crane_wing: { front: { x: -4, y: -30 }, back: { x: -8, y: 48 }, lean: -4 },
  low_hammer: { front: { x: -34, y: 10 }, back: { x: -24, y: -20 }, lean: 3 },
  long_hammer: { front: { x: -22, y: 72 }, back: { x: -14, y: -46 }, lean: 8 },
  windmill_fist: { front: { x: -24, y: 74 }, back: { x: -12, y: -58 }, lean: 8 },
};

/** Draws one fighter from its simulation state. It never changes that state. */
export class StickFighter implements AfterimageListener {
  public readonly fighter: Fighter;

  private readonly graphics: Phaser.GameObjects.Graphics;
  private readonly fighterSeedOffset: number;
  private readonly dodgeGhosts: GhostSnapshot[] = [];
  /** The pose drawn last, and the one being left behind, both relative to the feet. */
  private lastPose: { move: string; facing: 1 | -1; joints: SkeletonJoints } | null = null;
  private blend: { from: SkeletonJoints; startMs: number } | null = null;
  private appearance: AvatarAppearance;
  private inkColor: number;
  private accentColor: number;

  /** Where the fighter is drawn, which can be between two simulation steps. */
  public x: number;
  public y: number;

  constructor(scene: Phaser.Scene, fighter: Fighter, appearance: Partial<AvatarAppearance>) {
    this.fighter = fighter;
    this.appearance = { ...defaultAppearance(), ...appearance };
    this.inkColor = this.appearance.inkColor;
    this.accentColor = this.appearance.accentColor;
    this.x = fighter.x;
    this.y = fighter.y;

    let hash = 17;
    for (let i = 0; i < fighter.id.length; i++) {
      hash = (hash * 31 + fighter.id.charCodeAt(i)) & 0x7fffffff;
    }
    this.fighterSeedOffset = (hash % 997) * 0.13;

    this.graphics = scene.add.graphics();
    this.graphics.setDepth(20);
    fighter.afterimages = this;
    this.render();
  }

  /** Draws a fighter standing in their style's stance, as large as fits the canvas. */
  public static drawPortrait(
    scene: Phaser.Scene,
    canvas: HTMLCanvasElement,
    appearance: AvatarAppearance,
    style: FightingStyle,
  ): void {
    const scale = canvas.height / PORTRAIT_HEIGHT;
    const width = canvas.width / scale;
    const stage = { worldLeft: 0, worldRight: width, groundY: PORTRAIT_HEIGHT - 12 };
    const fighter = new Fighter(stage, {
      id: 'portrait',
      name: '',
      team: 0,
      startX: width / 2,
      facing: 1,
      style,
    });
    const view = new StickFighter(scene, fighter, appearance);
    view.graphics.setScale(scale);
    canvas.getContext('2d')?.clearRect(0, 0, canvas.width, canvas.height);
    // Phaser also accepts a canvas here, which its types leave out
    view.graphics.generateTexture(canvas as unknown as string, canvas.width, canvas.height);
    view.destroy();
  }

  public setAppearance(patch: Partial<AvatarAppearance>): void {
    this.appearance = { ...this.appearance, ...patch };
    this.inkColor = this.appearance.inkColor;
    this.accentColor = this.appearance.accentColor;
  }

  public getAppearance(): AvatarAppearance {
    return { ...this.appearance };
  }

  /**
   * Redraws the fighter `blend` of the way from its previous simulation step to its latest one,
   * so motion stays smooth on screens that don't refresh in time with the simulation.
   */
  public draw(blend: number): void {
    this.x = lerp(this.fighter.x, this.fighter.prevX, 1 - blend);
    this.y = lerp(this.fighter.y, this.fighter.prevY, 1 - blend);
    this.render();
  }

  public setAlpha(alpha: number): void {
    this.graphics.setAlpha(alpha);
  }

  public setDepth(depth: number): void {
    this.graphics.setDepth(depth);
  }

  public destroy(): void {
    this.fighter.afterimages = null;
    this.graphics.destroy();
  }

  public clear(): void {
    this.dodgeGhosts.length = 0;
  }

  public age(dtMs: number): void {
    for (let i = this.dodgeGhosts.length - 1; i >= 0; i--) {
      this.dodgeGhosts[i].ageMs += dtMs;
      if (this.dodgeGhosts[i].ageMs >= GHOST_MAX_AGE_MS) {
        this.dodgeGhosts.splice(i, 1);
      }
    }
  }

  public add(dx: number, dy: number, ageMs: number, keep = Infinity): void {
    // The pose is taken mid-step, from the exact simulated position
    this.x = this.fighter.x;
    this.y = this.fighter.y;
    this.dodgeGhosts.push({
      joints: offsetJoints(this.computeWorldPose(), dx, dy),
      facing: this.fighter.facing,
      ageMs,
    });
    while (this.dodgeGhosts.length > keep) {
      this.dodgeGhosts.shift();
    }
  }

  // ============================================================================
  // PROCEDURAL 11-JOINT SKELETON & NOTEBOOK BALLPOINT RENDERER
  // ============================================================================

  private render(): void {
    const g = this.graphics;
    g.clear();

    const staticSeed = this.fighterSeedOffset;

    // 1. Elliptical cross-hatched ink ground shadow at effective floorY beneath fighter
    this.drawGroundShadow(g, staticSeed);

    // 2. Translucent sketched ink afterimage ghosts during dodge / roll / backflip / auto combo
    for (let i = 0; i < this.dodgeGhosts.length; i++) {
      const ghost = this.dodgeGhosts[i];
      const lifeRatio = 1 - clamp(ghost.ageMs / GHOST_MAX_AGE_MS, 0, 1);
      const ghostAlpha = (0.16 + i * 0.12) * lifeRatio;
      if (ghostAlpha > 0.03) {
        this.drawSkeletonFigure(
          g,
          ghost.joints,
          ghost.facing,
          this.accentColor,
          this.accentColor,
          staticSeed + 19.7 * (i + 1),
          ghostAlpha,
          true,
        );
      }
    }

    const pose = this.smoothPose(this.computeWorldPose());

    // 3. Main articulated stick fighter skeleton
    const isHitFlashing = this.fighter.hitFlashMs > 0;
    const isInvulnShimmer = this.fighter.dodgeInvulnMs > 0;
    const mainColor = isHitFlashing ? this.accentColor : this.inkColor;
    const mainAlpha = isInvulnShimmer ? 0.76 : 1;

    this.drawSkeletonFigure(
      g,
      pose,
      this.spinTurn() < 0 ? (this.fighter.facing === 1 ? -1 : 1) : this.fighter.facing,
      mainColor,
      this.accentColor,
      staticSeed,
      mainAlpha,
      false,
    );

    // 4. Motion swooshes, speed streaks, hobbles, stunned stars, & auto combo effects
    this.drawCombatAccents(g, pose, staticSeed);
  }

  /**
   * Carries a flowing fighter from the pose it was last drawn in into the next move, so a string of
   * moves looks like one motion. Hits and grapples still snap.
   */
  private smoothPose(pose: SkeletonJoints): SkeletonJoints {
    const { action, currentAttack, currentTimeMs, facing, style } = this.fighter;
    const flows =
      STYLES[style].flowMoves !== undefined &&
      (action === 'idle' || action === 'walk' || action === 'attack' || action === 'special');
    if (!flows) {
      this.lastPose = null;
      return pose;
    }
    const move = currentAttack?.kind ?? action;
    if (this.lastPose && this.lastPose.move !== move) {
      this.blend = this.lastPose.facing === facing ? { from: this.lastPose.joints, startMs: currentTimeMs } : null;
    }
    const share = this.blend ? clamp((currentTimeMs - this.blend.startMs) / POSE_BLEND_MS, 0, 1) : 1;
    let drawn = pose;
    if (this.blend && share < 1) {
      drawn = blendJoints(offsetJoints(this.blend.from, this.x, this.y), pose, share * share * (3 - 2 * share));
    } else {
      this.blend = null;
    }
    this.lastPose = { move, facing, joints: offsetJoints(drawn, -this.x, -this.y) };
    return drawn;
  }

  private drawGroundShadow(g: Phaser.GameObjects.Graphics, seed: number): void {
    const floorY = this.fighter.getEffectiveFloorY();
    const heightAboveFloor = Math.max(0, floorY - this.y);
    const scale = Math.max(0.3, 1 / (1 + heightAboveFloor / 175));

    const widePoseFactor =
      this.fighter.action === 'ko' ||
      this.fighter.action === 'knockdown' ||
      (this.fighter.action === 'grabbed' && isGroundMove(this.fighter.grapplePose.move)) ||
      (this.fighter.action === 'attack' && this.fighter.currentAttack?.kind === 'slide_attack')
        ? 1.48
        : 1;
    const rx = 26 * scale * widePoseFactor;
    const ry = 6.2 * scale;
    const alpha = 0.27 * scale;

    // Sketched elliptical shadow perimeter
    const steps = 14;
    g.lineStyle(1.5, this.inkColor, alpha * 0.85);
    g.beginPath();
    for (let i = 0; i <= steps; i++) {
      const a = (i / steps) * Math.PI * 2;
      const jx = SketchGraphics.jitter(seed, 5 + i, 0.8);
      const jy = SketchGraphics.jitter(seed, 25 + i, 0.4);
      const px = this.x + Math.cos(a) * rx + jx;
      const py = floorY + Math.sin(a) * ry + jy;
      if (i === 0) {
        g.moveTo(px, py);
      } else {
        g.lineTo(px, py);
      }
    }
    g.strokePath();

    // Diagonal cross-hatched ballpoint shading strokes inside the shadow ellipse
    const hatchCount = Math.max(4, Math.round(7 * scale * widePoseFactor));
    for (let i = 0; i < hatchCount; i++) {
      const u = -0.78 + (1.56 * i) / Math.max(1, hatchCount - 1);
      const halfSpanY = Math.sqrt(Math.max(0, 1 - u * u)) * ry * 0.88;
      const cx = this.x + u * rx * 0.88;
      const slant = 4.2 * scale;
      SketchGraphics.sketchLine(
        g,
        cx - slant,
        floorY + halfSpanY,
        cx + slant,
        floorY - halfSpanY,
        this.inkColor,
        1.25,
        seed + 80 + i * 3.1,
        alpha * 0.92,
        false,
      );
    }
  }

  private drawSkeletonFigure(
    g: Phaser.GameObjects.Graphics,
    joints: SkeletonJoints,
    facing: 1 | -1,
    bodyColor: number,
    accentColor: number,
    seed: number,
    alpha: number,
    isGhost: boolean,
  ): void {
    const rearAlpha = alpha * (isGhost ? 0.72 : 0.78);
    const limbThickness = isGhost ? 2.5 : 3.4;
    const spineThickness = isGhost ? 2.7 : 3.8;

    // Rear leg & rear arm (slightly lighter alpha for 2D cel silhouette depth)
    SketchGraphics.sketchLimb(
      g,
      joints.hip.x,
      joints.hip.y,
      joints.backKnee.x,
      joints.backKnee.y,
      joints.backFoot.x,
      joints.backFoot.y,
      bodyColor,
      limbThickness * 0.92,
      seed + 11.1,
      rearAlpha,
    );

    SketchGraphics.sketchLimb(
      g,
      joints.shoulder.x,
      joints.shoulder.y,
      joints.backElbow.x,
      joints.backElbow.y,
      joints.backHand.x,
      joints.backHand.y,
      bodyColor,
      limbThickness * 0.92,
      seed + 22.3,
      rearAlpha,
    );

    // Rear geometric hand/fist shape ONLY when appearance.hasArmor === true
    if (this.fighter.styleSpec.fistsOnly) {
      this.drawGlove(g, joints.backElbow, joints.backHand, bodyColor, accentColor, seed + 29.4, rearAlpha, isGhost);
    } else if (this.appearance.hasArmor) {
      this.drawGeometricHand(g, joints.backHand, bodyColor, accentColor, seed + 29.4, rearAlpha, isGhost, 5.2);
    }

    // Torso spine (hip -> shoulder -> neck)
    SketchGraphics.sketchLine(
      g,
      joints.hip.x,
      joints.hip.y,
      joints.shoulder.x,
      joints.shoulder.y,
      bodyColor,
      spineThickness,
      seed + 33.7,
      alpha,
      true,
    );
    SketchGraphics.sketchLine(
      g,
      joints.shoulder.x,
      joints.shoulder.y,
      joints.neck.x,
      joints.neck.y,
      bodyColor,
      spineThickness * 0.92,
      seed + 39.5,
      alpha,
      !isGhost,
    );

    // Narrow upside-down inverted triangle (▽) torso armor when appearance.hasArmor === true
    if (this.appearance.hasArmor) {
      this.drawInvertedTriangleArmor(g, joints.shoulder, joints.hip, facing, accentColor, seed + 36.4, alpha, isGhost);
    }

    // Trailing headband ribbons behind head ONLY when headAccessory === 'headband'
    if (this.appearance.headAccessory === 'headband') {
      this.drawHeadbandRibbons(g, joints.head, facing, accentColor, seed + 44.9, alpha, isGhost);
    }

    // Head circle (radius ~15): Hollow vs Solid head style
    if (this.appearance.headSolid) {
      g.fillStyle(bodyColor, (isGhost ? 0.45 : 0.88) * alpha);
      g.fillCircle(joints.head.x, joints.head.y, HEAD_RADIUS - 0.5);
    } else if (!isGhost) {
      g.fillStyle(0xf6f2e7, 0.92 * alpha);
      g.fillCircle(joints.head.x, joints.head.y, HEAD_RADIUS - 1);
    }

    SketchGraphics.sketchCircle(
      g,
      joints.head.x,
      joints.head.y,
      HEAD_RADIUS,
      bodyColor,
      isGhost ? 2.4 : 3.3,
      seed + 55.2,
      alpha,
    );

    if (!isGhost) {
      const faceStrokeColor = this.appearance.headSolid ? 0xf6f2e7 : bodyColor;
      this.drawHeadAccessoryAndFace(
        g,
        joints.head,
        facing,
        faceStrokeColor,
        accentColor,
        seed + 63.8,
        alpha,
      );
    } else if (this.appearance.headAccessory !== 'none') {
      this.drawHeadAccessoryOutline(g, joints.head, facing, accentColor, seed + 63.8, alpha * 0.8, true);
    }

    // Front leg & front arm
    SketchGraphics.sketchLimb(
      g,
      joints.hip.x,
      joints.hip.y,
      joints.frontKnee.x,
      joints.frontKnee.y,
      joints.frontFoot.x,
      joints.frontFoot.y,
      bodyColor,
      limbThickness,
      seed + 71.4,
      alpha,
    );

    SketchGraphics.sketchLimb(
      g,
      joints.shoulder.x,
      joints.shoulder.y,
      joints.frontElbow.x,
      joints.frontElbow.y,
      joints.frontHand.x,
      joints.frontHand.y,
      bodyColor,
      limbThickness,
      seed + 83.6,
      alpha,
    );

    // Front geometric hand/fist shape ONLY when appearance.hasArmor === true
    // (When hasArmor === false, NO hands at wrist endpoints — pure classic raw stick limbs!)
    if (this.fighter.styleSpec.fistsOnly) {
      this.drawGlove(g, joints.frontElbow, joints.frontHand, bodyColor, accentColor, seed + 91.2, alpha, isGhost);
    } else if (this.appearance.hasArmor) {
      this.drawGeometricHand(g, joints.frontHand, bodyColor, accentColor, seed + 91.2, alpha, isGhost, 5.5);
    }
  }

  private drawInvertedTriangleArmor(
    g: Phaser.GameObjects.Graphics,
    shoulder: Vec2,
    hip: Vec2,
    facing: 1 | -1,
    accentColor: number,
    seed: number,
    alpha: number,
    isGhost: boolean,
  ): void {
    const dx = hip.x - shoulder.x;
    const dy = hip.y - shoulder.y;
    const spineLen = Math.hypot(dx, dy);
    if (spineLen < 4) {
      return;
    }

    const nx = -dy / spineLen;
    const ny = dx / spineLen;

    // Wide shoulders tapering down to a narrow point at the waist (▽)
    const halfWidthBack = 12;
    const halfWidthFront = 13.5;
    const leftSpan = facing === 1 ? halfWidthBack : halfWidthFront;
    const rightSpan = facing === 1 ? halfWidthFront : halfWidthBack;

    const topL: Vec2 = {
      x: shoulder.x - nx * leftSpan,
      y: shoulder.y - ny * leftSpan - 1,
    };
    const topR: Vec2 = {
      x: shoulder.x + nx * rightSpan,
      y: shoulder.y + ny * rightSpan - 1,
    };
    const waistTip: Vec2 = {
      x: hip.x + facing * 1,
      y: hip.y + 1,
    };

    if (!isGhost) {
      g.fillStyle(0xf6f2e7, 0.78 * alpha);
      g.fillTriangle(topL.x, topL.y, topR.x, topR.y, waistTip.x, waistTip.y);
      g.fillStyle(accentColor, 0.14 * alpha);
      g.fillTriangle(topL.x, topL.y, topR.x, topR.y, waistTip.x, waistTip.y);

      // Light cross-hatching inside the inverted triangle torso armor
      for (let i = 1; i <= 3; i++) {
        const t = i / 4.2;
        const hx1 = lerp(topL.x, waistTip.x, t);
        const hy1 = lerp(topL.y, waistTip.y, t);
        const hx2 = lerp(topR.x, waistTip.x, t * 0.72);
        const hy2 = lerp(topR.y, waistTip.y, t * 0.72);
        SketchGraphics.sketchLine(
          g,
          hx1,
          hy1,
          hx2,
          hy2,
          accentColor,
          1.2,
          seed + i * 4.3,
          alpha * 0.48,
          false,
        );
      }
    }

    SketchGraphics.sketchPolyline(
      g,
      [topL, topR, waistTip],
      accentColor,
      isGhost ? 1.8 : 2.5,
      seed + 1.7,
      alpha * 0.95,
      true,
      !isGhost,
    );
  }

  private drawGeometricHand(
    g: Phaser.GameObjects.Graphics,
    hand: Vec2,
    bodyColor: number,
    accentColor: number,
    seed: number,
    alpha: number,
    isGhost: boolean,
    radius: number,
  ): void {
    if (!isGhost) {
      g.fillStyle(0xf6f2e7, 0.9 * alpha);
      g.fillCircle(hand.x, hand.y, radius - 0.8);
      g.fillStyle(accentColor, 0.22 * alpha);
      g.fillCircle(hand.x, hand.y, radius - 0.8);
    }
    SketchGraphics.sketchCircle(
      g,
      hand.x,
      hand.y,
      radius,
      isGhost ? accentColor : bodyColor,
      isGhost ? 1.7 : 2.2,
      seed,
      alpha * 0.95,
    );
  }

  /** A boxing glove in the fighter's second color: a round mitt with a cuff at the wrist. */
  private drawGlove(
    g: Phaser.GameObjects.Graphics,
    elbow: Vec2,
    hand: Vec2,
    bodyColor: number,
    accentColor: number,
    seed: number,
    alpha: number,
    isGhost: boolean,
  ): void {
    const radius = 9;
    const length = Math.max(1, Math.hypot(hand.x - elbow.x, hand.y - elbow.y));
    const ux = (hand.x - elbow.x) / length;
    const uy = (hand.y - elbow.y) / length;
    if (!isGhost) {
      g.fillStyle(0xf6f2e7, alpha);
      g.fillCircle(hand.x, hand.y, radius);
      g.fillStyle(accentColor, 0.62 * alpha);
      g.fillCircle(hand.x, hand.y, radius);
    }
    SketchGraphics.sketchCircle(
      g, hand.x, hand.y, radius, isGhost ? accentColor : bodyColor, isGhost ? 1.7 : 2.4, seed, alpha * 0.95,
    );
    const cuffX = hand.x - ux * (radius + 2);
    const cuffY = hand.y - uy * (radius + 2);
    SketchGraphics.sketchLine(
      g, cuffX - uy * 6, cuffY + ux * 6, cuffX + uy * 6, cuffY - ux * 6, accentColor, 4, seed + 3, alpha, false,
    );
  }

  private drawHeadbandRibbons(
    g: Phaser.GameObjects.Graphics,
    head: Vec2,
    facing: 1 | -1,
    accentColor: number,
    seed: number,
    alpha: number,
    isGhost: boolean,
  ): void {
    const knotX = head.x - facing * (HEAD_RADIUS - 1);
    const knotY = head.y - 4;

    const windDrag = clamp(-this.fighter.vx * 0.045, -18, 18) - facing * 15;
    const verticalFlutter = clamp(-this.fighter.vy * 0.02, -10, 12);
    const wave1 = Math.sin(this.fighter.currentTimeMs * 0.013 + this.fighterSeedOffset) * 5.5;
    const wave2 = Math.cos(this.fighter.currentTimeMs * 0.011 + this.fighterSeedOffset + 1.1) * 6.5;

    const mid1X = knotX + windDrag * 0.55 - facing * 4;
    const mid1Y = knotY + 3 + verticalFlutter * 0.45 + wave1 * 0.6;
    const tip1X = knotX + windDrag * 1.25 - facing * 10;
    const tip1Y = knotY + 8 + verticalFlutter + wave1;

    SketchGraphics.sketchLimb(
      g,
      knotX,
      knotY,
      mid1X,
      mid1Y,
      tip1X,
      tip1Y,
      accentColor,
      isGhost ? 1.8 : 2.5,
      seed + 3.3,
      alpha * 0.92,
    );

    if (!isGhost) {
      const mid2X = knotX + windDrag * 0.45 - facing * 2;
      const mid2Y = knotY + 8 + verticalFlutter * 0.4 + wave2 * 0.5;
      const tip2X = knotX + windDrag * 1.05 - facing * 7;
      const tip2Y = knotY + 16 + verticalFlutter * 0.9 + wave2;

      SketchGraphics.sketchLimb(
        g,
        knotX,
        knotY + 2,
        mid2X,
        mid2Y,
        tip2X,
        tip2Y,
        accentColor,
        2.1,
        seed + 9.7,
        alpha * 0.8,
      );
    }
  }

  private drawHeadAccessoryOutline(
    g: Phaser.GameObjects.Graphics,
    head: Vec2,
    facing: 1 | -1,
    accentColor: number,
    seed: number,
    alpha: number,
    isGhost: boolean,
  ): void {
    switch (this.appearance.headAccessory) {
      case 'none':
        break;

      case 'headband': {
        SketchGraphics.sketchLine(
          g,
          head.x - (HEAD_RADIUS - 1.5),
          head.y - 5 + (facing === 1 ? 0.5 : -0.5),
          head.x + (HEAD_RADIUS - 1.5),
          head.y - 5 + (facing === 1 ? -0.5 : 0.5),
          accentColor,
          isGhost ? 2.2 : 3.1,
          seed + 2.1,
          alpha,
          !isGhost,
        );
        break;
      }

      case 'cap': {
        // Sketched street cap crown dome + forward-facing brim
        const crownPoints: Vec2[] = [
          { x: head.x - facing * (HEAD_RADIUS + 0.5), y: head.y - 4 },
          { x: head.x - facing * 10, y: head.y - HEAD_RADIUS - 3 },
          { x: head.x + facing * 3, y: head.y - HEAD_RADIUS - 4 },
          { x: head.x + facing * (HEAD_RADIUS - 0.5), y: head.y - 5 },
        ];
        if (!isGhost) {
          g.fillStyle(accentColor, 0.24 * alpha);
          g.beginPath();
          g.moveTo(crownPoints[0].x, crownPoints[0].y);
          for (let i = 1; i < crownPoints.length; i++) {
            g.lineTo(crownPoints[i].x, crownPoints[i].y);
          }
          g.closePath();
          g.fillPath();
        }
        SketchGraphics.sketchPolyline(
          g,
          crownPoints,
          accentColor,
          isGhost ? 1.9 : 2.5,
          seed + 3.1,
          alpha,
          true,
          !isGhost,
        );
        // Forward-facing cap brim
        const brimStart: Vec2 = { x: head.x + facing * (HEAD_RADIUS - 3), y: head.y - 5 };
        const brimTip: Vec2 = { x: head.x + facing * (HEAD_RADIUS + 12), y: head.y - 3.5 };
        const brimUnder: Vec2 = { x: head.x + facing * (HEAD_RADIUS - 1), y: head.y - 2.5 };
        SketchGraphics.sketchPolyline(
          g,
          [brimStart, brimTip, brimUnder],
          accentColor,
          isGhost ? 2.0 : 2.7,
          seed + 5.7,
          alpha,
          false,
          !isGhost,
        );
        break;
      }

      case 'helmet': {
        // Angular sketched visor helmet over head
        const shellPoints: Vec2[] = [
          { x: head.x - facing * (HEAD_RADIUS + 2), y: head.y + 6 },
          { x: head.x - facing * (HEAD_RADIUS + 3), y: head.y - 7 },
          { x: head.x - facing * 5, y: head.y - HEAD_RADIUS - 5 },
          { x: head.x + facing * 10, y: head.y - HEAD_RADIUS - 3 },
          { x: head.x + facing * (HEAD_RADIUS + 3), y: head.y - 3 },
          { x: head.x + facing * 5, y: head.y - 1 },
          { x: head.x + facing * (HEAD_RADIUS + 1), y: head.y + 8 },
        ];
        if (!isGhost) {
          g.fillStyle(accentColor, 0.2 * alpha);
          g.beginPath();
          g.moveTo(shellPoints[0].x, shellPoints[0].y);
          for (let i = 1; i < shellPoints.length; i++) {
            g.lineTo(shellPoints[i].x, shellPoints[i].y);
          }
          g.closePath();
          g.fillPath();
        }
        SketchGraphics.sketchPolyline(
          g,
          shellPoints,
          accentColor,
          isGhost ? 1.9 : 2.5,
          seed + 7.4,
          alpha,
          false,
          !isGhost,
        );
        // Angular visor bar across eye line
        SketchGraphics.sketchLine(
          g,
          head.x + facing * 1,
          head.y - 1.5,
          head.x + facing * (HEAD_RADIUS + 3.5),
          head.y - 2.5,
          accentColor,
          isGhost ? 2.1 : 3.0,
          seed + 9.2,
          alpha * 0.95,
          false,
        );
        break;
      }
    }
  }

  private drawHeadAccessoryAndFace(
    g: Phaser.GameObjects.Graphics,
    head: Vec2,
    facing: 1 | -1,
    faceColor: number,
    accentColor: number,
    seed: number,
    alpha: number,
  ): void {
    this.drawHeadAccessoryOutline(g, head, facing, accentColor, seed, alpha, false);

    const eyeCenterX = head.x + facing * 5.8;
    const eyeY = head.y + 0.5;

    if (this.fighter.action === 'ko') {
      // Classic X notebook KO eyes
      SketchGraphics.sketchLine(
        g,
        eyeCenterX - 3,
        eyeY - 3,
        eyeCenterX + 3,
        eyeY + 3,
        faceColor,
        2.0,
        seed + 12.1,
        alpha,
        false,
      );
      SketchGraphics.sketchLine(
        g,
        eyeCenterX + 3,
        eyeY - 3,
        eyeCenterX - 3,
        eyeY + 3,
        faceColor,
        2.0,
        seed + 13.7,
        alpha,
        false,
      );
      return;
    }

    if (this.fighter.action === 'stunned' || this.fighter.isFloored) {
      // Dizzy notebook spiral eye + wobbly mouth
      SketchGraphics.sketchCircle(
        g,
        eyeCenterX,
        eyeY,
        3.2,
        faceColor,
        1.8,
        seed + 14.2,
        alpha,
      );
      g.fillStyle(faceColor, alpha);
      g.fillCircle(eyeCenterX, eyeY, 1.1);
      SketchGraphics.sketchLine(
        g,
        head.x + facing * 2.5,
        head.y + 6.5,
        head.x + facing * 8.2,
        head.y + 5.2,
        faceColor,
        1.7,
        seed + 15.6,
        alpha,
        false,
      );
      return;
    }

    if (
      this.fighter.action === 'hitstun' ||
      this.fighter.action === 'knockdown' ||
      this.fighter.hitFlashMs > 0
    ) {
      // Expressive hurt/annoyed chevron (> or <) wince tick
      const tipX = eyeCenterX + facing * 2.5;
      const backX = eyeCenterX - facing * 3.5;
      SketchGraphics.sketchLine(
        g,
        backX,
        eyeY - 3.2,
        tipX,
        eyeY,
        faceColor,
        2.1,
        seed + 16.2,
        alpha,
        false,
      );
      SketchGraphics.sketchLine(
        g,
        tipX,
        eyeY,
        backX,
        eyeY + 3.2,
        faceColor,
        2.1,
        seed + 18.4,
        alpha,
        false,
      );
      // Gritted teeth / grimace tick
      SketchGraphics.sketchLine(
        g,
        head.x + facing * 3,
        head.y + 6.5,
        head.x + facing * 8.5,
        head.y + 5.5,
        faceColor,
        1.8,
        seed + 20.9,
        alpha,
        false,
      );
      return;
    }

    if (this.fighter.action === 'victory') {
      // Proud arched eye + confident smirk
      SketchGraphics.sketchLine(
        g,
        eyeCenterX - facing * 3,
        eyeY - 1,
        eyeCenterX + facing * 3,
        eyeY - 2.5,
        faceColor,
        2.2,
        seed + 22.1,
        alpha,
        false,
      );
      SketchGraphics.sketchLine(
        g,
        head.x + facing * 2.5,
        head.y + 6,
        head.x + facing * 8.5,
        head.y + 4,
        faceColor,
        1.9,
        seed + 24.3,
        alpha,
        false,
      );
      return;
    }

    // Fierce determined street-fighter angry brow & sharp eye tick
    const browBackX = eyeCenterX - facing * 4.2;
    const browFrontX = eyeCenterX + facing * 4.2;
    SketchGraphics.sketchLine(
      g,
      browBackX,
      eyeY - 3.6,
      browFrontX,
      eyeY - 0.8,
      faceColor,
      2.2,
      seed + 27.5,
      alpha,
      false,
    );
    g.fillStyle(faceColor, alpha);
    g.fillCircle(eyeCenterX + facing * 1.2, eyeY + 1.2, 1.9);

    // Extra manga/notebook anger vein tick on temple during attacks, specials, or 2+ hit combos
    if (this.fighter.action === 'attack' || this.fighter.action === 'special' || this.fighter.comboCount >= 2) {
      const vx = head.x - facing * 4.5;
      const vy = head.y - 9.5;
      SketchGraphics.sketchLine(g, vx - 2.5, vy, vx + 2.5, vy, accentColor, 1.5, seed + 31, alpha, false);
      SketchGraphics.sketchLine(g, vx, vy - 2.5, vx, vy + 2.5, accentColor, 1.5, seed + 32, alpha, false);
    }
  }

  private drawCombatAccents(
    g: Phaser.GameObjects.Graphics,
    pose: SkeletonJoints,
    seed: number,
  ): void {
    // 1. Arena Speed Boost sketched ink speed streaks behind torso
    if (this.fighter.speedBoostMs > 0 && this.fighter.action !== 'ko') {
      const trailDir: 1 | -1 =
        Math.abs(this.fighter.vx) > 25 ? (this.fighter.vx > 0 ? -1 : 1) : (this.fighter.facing === 1 ? -1 : 1);
      const streakLenBase = Math.abs(this.fighter.vx) > 40 ? 34 : 18;
      for (let i = 0; i < 4; i++) {
        const yOff = -96 + i * 18;
        const jitterX = SketchGraphics.jitter(seed, 310 + i * 3, 5);
        const startX = this.x + trailDir * (14 + (i % 2) * 6) + jitterX;
        const endX = startX + trailDir * (streakLenBase + (i === 1 ? 10 : 0));
        SketchGraphics.sketchLine(
          g,
          startX,
          this.y + yOff,
          endX,
          this.y + yOff,
          this.accentColor,
          1.9,
          seed + 320 + i * 7.3,
          0.74,
          false,
        );
      }
    }

    // 2. Rings around the feet, one for each spin the next one can build on
    for (let i = 0; i < this.fighter.momentum; i++) {
      this.drawSpinRing(g, 30 + i * 12, 4 + i * 9, seed + 400 + i * 11, 0.45);
    }

    // Short cracks in the ground beside a rooted fighter's feet
    if (this.fighter.isRooted && this.fighter.isGrounded) {
      for (const foot of [pose.frontFoot, pose.backFoot]) {
        const away = foot.x >= this.x ? 1 : -1;
        for (const [i, reach] of [15, 9].entries()) {
          SketchGraphics.sketchLine(
            g, foot.x + away * 5, this.y + 1, foot.x + away * (5 + reach), this.y + 3 + i * 5,
            this.accentColor, 2.2, seed + 430 + i, 0.7, false,
          );
        }
      }
    }

    // 3. Arc in front of a block. It shrinks as the guard wears down, then turns red and flickers
    if (this.fighter.action === 'block') {
      const { arc } = this.guardShape();
      const strength = this.fighter.guard / GUARD.max;
      const isWeak = this.fighter.guard < GUARD.weakBelow;
      const half = lerp(0.2, 0.68, strength);
      const isHit = this.fighter.blockFlashMs > 0;
      SketchGraphics.sketchArc(
        g,
        this.x + this.fighter.facing * arc.x,
        this.y + arc.y,
        this.fighter.isCrouching ? 28 : 34,
        mirrorAngle(arc.tilt - half, this.fighter.facing),
        mirrorAngle(arc.tilt + half, this.fighter.facing),
        isWeak ? 0xdc2626 : this.accentColor,
        isHit ? 3.4 : 2.1,
        seed + 111.3,
        isHit ? 0.92 : isWeak ? 0.55 + Math.sin(this.fighter.currentTimeMs * 0.03) * 0.35 : 0.42,
      );
    }

    // 4. Hurt sweat / ink shock ticks
    if (this.fighter.action === 'hitstun' || this.fighter.hitFlashMs > 0) {
      for (let i = 0; i < 3; i++) {
        const angle = mirrorAngle(Math.PI - 0.55 + i * 0.45, this.fighter.facing);
        const r1 = HEAD_RADIUS + 5;
        const r2 = HEAD_RADIUS + 13 + (i % 2) * 4;
        SketchGraphics.sketchLine(
          g,
          pose.head.x + Math.cos(angle) * r1,
          pose.head.y + Math.sin(angle) * r1,
          pose.head.x + Math.cos(angle) * r2,
          pose.head.y + Math.sin(angle) * r2,
          this.accentColor,
          2.0,
          seed + 140 + i * 5,
          0.85,
          false,
        );
      }
    }

    // 5. Hobbling injury visual indicators (limp, arm_hurt, slow_react)
    if (this.fighter.action !== 'ko') {
      if (this.fighter.hobbles.limpMs > 0) {
        // Hurt knee ache ticks
        const kx = pose.frontKnee.x;
        const ky = pose.frontKnee.y;
        SketchGraphics.sketchLine(
          g,
          kx + this.fighter.facing * 5,
          ky - 4,
          kx + this.fighter.facing * 11,
          ky - 7,
          0xb91c1c,
          1.7,
          seed + 501,
          0.82,
          false,
        );
        SketchGraphics.sketchLine(
          g,
          kx + this.fighter.facing * 5,
          ky + 2,
          kx + this.fighter.facing * 11,
          ky + 5,
          0xb91c1c,
          1.7,
          seed + 505,
          0.82,
          false,
        );
      }

      if (this.fighter.hobbles.armHurtMs > 0) {
        // Jittery hurt-arm spark ticks around front elbow & forearm
        const ax = (pose.frontElbow.x + pose.frontHand.x) * 0.5;
        const ay = (pose.frontElbow.y + pose.frontHand.y) * 0.5;
        for (let i = 0; i < 3; i++) {
          const ang = seed * 1.9 + i * 2.1;
          const sx = ax + Math.cos(ang) * 6;
          const sy = ay + Math.sin(ang) * 6;
          const ex = ax + Math.cos(ang + 0.35) * 13;
          const ey = ay + Math.sin(ang + 0.35) * 13;
          SketchGraphics.sketchLine(
            g,
            sx,
            sy,
            ex,
            ey,
            0xd97706,
            1.8,
            seed + 520 + i * 4,
            0.88,
            false,
          );
        }
      }

      if (this.fighter.hobbles.slowReactMs > 0) {
        // Wavy daze lines near both temples
        for (const side of [-1, 1] as const) {
          const baseX = pose.head.x + side * (HEAD_RADIUS + 6);
          const baseY = pose.head.y - 8;
          const wavePts: Vec2[] = [
            { x: baseX, y: baseY - 6 },
            { x: baseX + side * 3.5, y: baseY - 2 },
            { x: baseX - side * 2.5, y: baseY + 2 },
            { x: baseX + side * 3, y: baseY + 6 },
          ];
          SketchGraphics.sketchPolyline(
            g,
            wavePts,
            this.accentColor,
            1.6,
            seed + 540 + side * 9,
            0.78,
            false,
            false,
          );
        }
      }
    }

    // 6. Stunned state: 3 orbiting sketched stars above head!
    if (this.fighter.action === 'stunned' || this.fighter.isFloored) {
      const haloY = pose.head.y - 24;
      SketchGraphics.sketchCircle(
        g,
        pose.head.x,
        haloY,
        16,
        this.accentColor,
        1.3,
        seed + 150,
        0.38,
      );
      for (let i = 0; i < 3; i++) {
        const orbitAngle = this.fighter.currentTimeMs * 0.0058 + (i * Math.PI * 2) / 3;
        const starX = pose.head.x + Math.cos(orbitAngle) * 16;
        const starY = haloY + Math.sin(orbitAngle) * 5.2;
        SketchGraphics.sketchBurst(
          g,
          starX,
          starY,
          5.8,
          5,
          i % 2 === 0 ? 0xd97706 : this.accentColor,
          1.7,
          seed + 155 + i * 11,
          0.92,
        );
      }
    }

    // 8. KO dizzy halo star above head
    if (this.fighter.action === 'ko') {
      const orbitX = pose.head.x + Math.cos(this.fighter.currentTimeMs * 0.006) * 8;
      const orbitY = pose.head.y - 22;
      SketchGraphics.sketchCircle(g, pose.head.x, orbitY, 13, this.accentColor, 1.5, seed + 160, 0.55);
      SketchGraphics.sketchBurst(g, orbitX, orbitY - 2, 6, 5, this.accentColor, 1.6, seed + 165, 0.85);
    }

    // 9. Acrobatic Spin Swooshes for Backflip & Ground Roll
    if (this.fighter.action === 'backflip') {
      const progress = clamp(1 - this.fighter.stateTimerMs / BACKFLIP_DURATION_MS, 0, 1);
      const spinAlpha = Math.sin(progress * Math.PI) * 0.72;
      if (spinAlpha > 0.06) {
        const arcCenter = -progress * Math.PI * 2;
        SketchGraphics.sketchArc(
          g,
          this.x,
          this.y - 62,
          44,
          mirrorAngle(arcCenter - 0.95, this.fighter.facing),
          mirrorAngle(arcCenter + 0.85, this.fighter.facing),
          this.accentColor,
          2.6,
          seed + 182,
          spinAlpha,
        );
      }
    } else if (this.fighter.action === 'roll') {
      const progress = clamp(1 - this.fighter.stateTimerMs / ROLL_DURATION_MS, 0, 1);
      const rollAlpha = Math.sin(progress * Math.PI) * 0.68;
      if (rollAlpha > 0.06) {
        const arcCenter = -progress * Math.PI * 2;
        SketchGraphics.sketchArc(
          g,
          this.x,
          this.y - 34,
          32,
          mirrorAngle(arcCenter - 0.9, this.fighter.facing),
          mirrorAngle(arcCenter + 0.8, this.fighter.facing),
          this.accentColor,
          2.4,
          seed + 191,
          rollAlpha,
        );
      }
    }

    if (this.fighter.holdGrip !== null) {
      this.drawHoldGrip(g, this.fighter.holdGrip, seed + 470);
    }

    const combo = this.fighter.autoCombo;
    if (combo?.isRolling) {
      this.drawComboWind(g, combo.isFinisher, seed + 440);
    }

    // 10. Attack Motion Swooshes
    if ((this.fighter.action === 'attack' || this.fighter.action === 'special') && this.fighter.currentAttack !== null) {
      const spec = ATTACK_SPECS[this.fighter.currentAttack.kind];
      const recoveryMs = this.fighter.getEffectiveRecoveryMs(spec);
      const elapsed = this.fighter.currentAttack.elapsedMs;
      const swooshStart = spec.startupMs * 0.65;
      const swooshEnd = spec.startupMs + spec.activeMs + recoveryMs * 0.35;

      if (elapsed >= swooshStart && elapsed <= swooshEnd) {
        const t = (elapsed - swooshStart) / Math.max(1, swooshEnd - swooshStart);
        const swooshAlpha = Math.sin(clamp(t, 0, 1) * Math.PI) * 0.9;
        if (swooshAlpha > 0.06) {
          this.drawAttackSwoosh(g, this.fighter.currentAttack.kind, pose, swooshAlpha, seed + 200);
        }
      }
    }
  }

  private drawAttackSwoosh(
    g: Phaser.GameObjects.Graphics,
    kind: AttackKind,
    pose: SkeletonJoints,
    alpha: number,
    seed: number,
  ): void {
    const f = this.fighter.facing;
    switch (kind) {
      case 'jab': {
        SketchGraphics.sketchArc(
          g,
          this.x + f * 32,
          this.y - 101,
          42,
          mirrorAngle(-0.42, f),
          mirrorAngle(0.32, f),
          this.accentColor,
          2.6,
          seed + 1,
          alpha,
        );
        SketchGraphics.sketchLine(
          g,
          pose.shoulder.x + f * 8,
          pose.frontHand.y - 3,
          pose.frontHand.x - f * 4,
          pose.frontHand.y - 3,
          this.accentColor,
          2.0,
          seed + 2,
          alpha * 0.75,
          false,
        );
        break;
      }
      case 'cross': {
        SketchGraphics.sketchArc(
          g,
          this.x + f * 30,
          this.y - 99,
          54,
          mirrorAngle(-0.56, f),
          mirrorAngle(0.45, f),
          this.accentColor,
          3.2,
          seed + 5,
          alpha,
        );
        break;
      }
      case 'hook': {
        SketchGraphics.sketchArc(
          g,
          this.x + f * 20,
          this.y - 106,
          52,
          mirrorAngle(-1.08, f),
          mirrorAngle(0.44, f),
          this.accentColor,
          3.4,
          seed + 6,
          alpha,
        );
        break;
      }
      case 'elbow': {
        SketchGraphics.sketchArc(
          g,
          this.x + f * 18,
          this.y - 100,
          38,
          mirrorAngle(-0.74, f),
          mirrorAngle(0.52, f),
          this.accentColor,
          3.1,
          seed + 7,
          alpha,
        );
        break;
      }
      case 'uppercut': {
        SketchGraphics.sketchArc(
          g,
          this.x + f * 10,
          this.y - 96,
          56,
          mirrorAngle(0.62, f),
          mirrorAngle(-1.24, f),
          this.accentColor,
          3.5,
          seed + 9,
          alpha,
        );
        break;
      }
      case 'body_shot': {
        SketchGraphics.sketchArc(
          g,
          this.x + f * 22,
          this.y - 78,
          48,
          mirrorAngle(0.58, f),
          mirrorAngle(-0.34, f),
          this.accentColor,
          3.1,
          seed + 10,
          alpha,
        );
        break;
      }
      case 'low_punch': {
        SketchGraphics.sketchArc(
          g,
          this.x + f * 24,
          this.y - 56,
          44,
          mirrorAngle(-0.36, f),
          mirrorAngle(0.38, f),
          this.accentColor,
          2.8,
          seed + 11,
          alpha,
        );
        break;
      }
      case 'air_punch': {
        SketchGraphics.sketchArc(
          g,
          this.x + f * 26,
          this.y - 84,
          50,
          mirrorAngle(-0.62, f),
          mirrorAngle(0.52, f),
          this.accentColor,
          3.1,
          seed + 12,
          alpha,
        );
        SketchGraphics.sketchLine(
          g,
          pose.shoulder.x,
          pose.shoulder.y - 4,
          pose.frontHand.x,
          pose.frontHand.y,
          this.accentColor,
          2.0,
          seed + 14,
          alpha * 0.72,
          false,
        );
        break;
      }
      case 'front_kick': {
        SketchGraphics.sketchArc(
          g,
          this.x + f * 30,
          this.y - 84,
          60,
          mirrorAngle(0.44, f),
          mirrorAngle(-0.34, f),
          this.accentColor,
          3.0,
          seed + 13,
          alpha,
        );
        break;
      }
      case 'high_kick': {
        SketchGraphics.sketchArc(
          g,
          this.x + f * 18,
          this.y - 84,
          72,
          mirrorAngle(0.48, f),
          mirrorAngle(-0.88, f),
          this.accentColor,
          3.5,
          seed + 17,
          alpha,
        );
        break;
      }
      case 'higher_kick': {
        SketchGraphics.sketchArc(
          g,
          this.x + f * 12,
          this.y - 86,
          78,
          mirrorAngle(0.42, f),
          mirrorAngle(-1.34, f),
          this.accentColor,
          3.8,
          seed + 18,
          alpha,
        );
        break;
      }
      case 'lower_kick': {
        SketchGraphics.sketchArc(
          g,
          this.x + f * 24,
          this.y - 72,
          60,
          mirrorAngle(0.46, f),
          mirrorAngle(-0.28, f),
          this.accentColor,
          3.1,
          seed + 19,
          alpha,
        );
        break;
      }
      case 'leg_kick': {
        SketchGraphics.sketchArc(
          g,
          this.x + f * 22,
          this.y - 44,
          58,
          mirrorAngle(-0.36, f),
          mirrorAngle(0.38, f),
          this.accentColor,
          3.1,
          seed + 20,
          alpha,
        );
        break;
      }
      case 'low_sweep': {
        SketchGraphics.sketchArc(
          g,
          this.x + f * 16,
          this.y - 16,
          72,
          mirrorAngle(0.32, f),
          mirrorAngle(-0.18, f),
          this.accentColor,
          3.3,
          seed + 21,
          alpha,
        );
        break;
      }
      case 'stomp': {
        SketchGraphics.sketchArc(
          g,
          this.x + f * 18,
          this.y - 34,
          42,
          mirrorAngle(-0.78, f),
          mirrorAngle(0.55, f),
          this.accentColor,
          3.2,
          seed + 22,
          alpha,
        );
        SketchGraphics.sketchLine(
          g,
          pose.frontFoot.x - 10,
          this.y - 3,
          pose.frontFoot.x + 12,
          this.y - 3,
          this.accentColor,
          2.2,
          seed + 23,
          alpha * 0.8,
          false,
        );
        break;
      }
      case 'spinning_backhand':
      case 'spinning_elbow': {
        // A flat ring around the body shows the turn
        const isElbow = kind === 'spinning_elbow';
        this.drawSpinRing(g, isElbow ? 38 : 62, isElbow ? 100 : 102, seed + 9, alpha);
        break;
      }
      case 'side_kick': {
        const footReach = (pose.frontFoot.x - this.x) * f;
        for (const [i, dy] of (footReach > 60 ? [-9, 0, 9] : []).entries()) {
          SketchGraphics.sketchLine(
            g,
            this.x + f * (34 + Math.abs(dy)),
            pose.frontFoot.y + dy,
            this.x + f * (footReach - 10 - Math.abs(dy)),
            pose.frontFoot.y + dy,
            this.accentColor,
            2.6,
            seed + 14 + i,
            alpha,
            false,
          );
        }
        SketchGraphics.sketchArc(
          g,
          this.x + f * 58,
          this.y - 84,
          34,
          mirrorAngle(-0.8, f),
          mirrorAngle(0.8, f),
          this.accentColor,
          3.2,
          seed + 18,
          alpha,
        );
        break;
      }
      case 'roundhouse_kick': {
        SketchGraphics.sketchArc(
          g,
          this.x + f * 14,
          this.y - 82,
          80,
          mirrorAngle(0.95, f),
          mirrorAngle(-1.25, f),
          this.accentColor,
          3.8,
          seed + 19,
          alpha,
        );
        SketchGraphics.sketchArc(
          g,
          this.x + f * 14,
          this.y - 82,
          68,
          mirrorAngle(0.6, f),
          mirrorAngle(-1.0, f),
          this.accentColor,
          2.2,
          seed + 20,
          alpha,
        );
        break;
      }
      case 'air_kick': {
        SketchGraphics.sketchArc(
          g,
          this.x + f * 24,
          this.y - 64,
          60,
          mirrorAngle(-0.45, f),
          mirrorAngle(0.48, f),
          this.accentColor,
          3.2,
          seed + 25,
          alpha,
        );
        SketchGraphics.sketchLine(
          g,
          this.x - f * 38,
          this.y - 80,
          this.x + f * 18,
          this.y - 68,
          this.accentColor,
          2.0,
          seed + 27,
          alpha * 0.7,
          false,
        );
        break;
      }
      case 'slide_attack': {
        SketchGraphics.sketchArc(
          g,
          this.x + f * 24,
          this.y - 16,
          64,
          mirrorAngle(-0.24, f),
          mirrorAngle(0.22, f),
          this.accentColor,
          3.3,
          seed + 28,
          alpha,
        );
        for (let i = 0; i < 3; i++) {
          const sy = this.y - 5 - i * 8;
          SketchGraphics.sketchLine(
            g,
            this.x - f * (34 + i * 10),
            sy,
            this.x + f * (48 - i * 10),
            sy,
            this.accentColor,
            2.0,
            seed + 29 + i,
            alpha * 0.78,
            false,
          );
        }
        break;
      }
      case 'haymaker': {
        this.drawArc(g, 24, 100, 62, -1.5, 0.5, 4.2, seed + 31, alpha);
        this.drawArc(g, 22, 100, 50, -1.2, 0.3, 2.4, seed + 33, alpha * 0.8);
        break;
      }
      case 'lead_hook': {
        this.drawArc(g, 20, 108, 48, -1.0, 0.4, 3.2, seed + 240, alpha);
        break;
      }
      case 'overhand': {
        this.drawArc(g, 22, 98, 64, -1.5, 0.15, 4.2, seed + 242, alpha);
        this.drawArc(g, 20, 98, 52, -1.25, 0, 2.4, seed + 244, alpha * 0.8);
        break;
      }
      case 'body_jab': {
        this.drawPushLines(g, pose.frontHand, 34, seed + 246, alpha);
        break;
      }
      case 'liver_shot': {
        this.drawArc(g, 20, 72, 48, 1.0, -0.2, 3.6, seed + 250, alpha);
        this.drawArc(g, 18, 70, 38, 0.8, -0.1, 2.2, seed + 252, alpha * 0.75);
        break;
      }
      case 'rising_elbow': {
        this.drawArc(g, 14, 104, 44, 0.95, -1.15, 3.6, seed + 34, alpha);
        this.drawArc(g, 12, 100, 34, 0.7, -0.9, 2.2, seed + 35, alpha * 0.75);
        break;
      }
      case 'teep': {
        this.drawPushLines(g, pose.frontFoot, 44, seed + 36, alpha);
        this.drawArc(g, 66, 88, 34, -0.9, 0.9, 4.2, seed + 40, alpha);
        this.drawArc(g, 80, 88, 34, -0.7, 0.7, 2.6, seed + 41, alpha * 0.7);
        break;
      }
      case 'slicing_elbow': {
        // A single thin cut across the face
        this.drawSlash(g, 22, 128, 78, 112, seed + 92, alpha);
        break;
      }
      case 'chopping_elbow': {
        this.drawArc(g, 10, 96, 56, -1.35, 0.35, 4.6, seed + 94, alpha);
        this.drawArc(g, 10, 96, 44, -1.1, 0.2, 2.6, seed + 95, alpha * 0.7);
        break;
      }
      case 'long_knee': {
        this.drawPushLines(g, { x: pose.backKnee.x + f * 12, y: pose.backKnee.y }, 20, seed + 96, alpha);
        this.drawArc(g, 40, 80, 30, -0.9, 0.9, 3.8, seed + 100, alpha);
        break;
      }
      case 'shin_high':
      case 'shin_body':
      case 'shin_low': {
        // A thick sweep that starts behind the body and ends beyond the target
        const up = -SHIN_KICK_POSES[kind].foot.y;
        this.drawShinSweep(g, up, 88, 6, seed + 101, alpha);
        this.drawShinSweep(g, up, 74, 3.4, seed + 103, alpha * 0.75);
        this.drawShinSweep(g, up, 60, 2, seed + 105, alpha * 0.5);
        break;
      }
      case 'flying_knee': {
        this.drawArc(g, 14, 72, 42, 0.9, -0.75, 3.6, seed + 41, alpha);
        for (const [i, dy] of [-104, -84, -62].entries()) {
          SketchGraphics.sketchLine(
            g,
            this.x - f * (52 - i * 6),
            this.y + dy + 14,
            this.x - f * 16,
            this.y + dy,
            this.accentColor,
            2.2,
            seed + 42 + i,
            alpha * 0.75,
            false,
          );
        }
        break;
      }
      case 'double_round_kick': {
        const isSecond = (this.fighter.currentAttack?.hitIndex ?? 0) > 0;
        if (isSecond) {
          this.drawArc(g, 16, 82, 72, 0.6, -0.95, 3.8, seed + 45, alpha);
        }
        this.drawArc(g, 18, 66, 66, 0.75, -0.55, isSecond ? 2 : 3.6, seed + 46, alpha * (isSecond ? 0.55 : 1));
        break;
      }
      case 'axe_kick': {
        this.drawArc(g, 8, 76, 78, -1.35, 0.1, 4.2, seed + 47, alpha);
        this.drawArc(g, 8, 76, 64, -1.15, -0.1, 2.3, seed + 48, alpha * 0.75);
        break;
      }
      case 'cut_kick': {
        this.drawPushLines(g, pose.frontFoot, 36, seed + 49, alpha);
        this.drawArc(g, 60, 38, 26, -0.9, 0.9, 3, seed + 53, alpha);
        break;
      }
      case 'tornado_kick': {
        // Rings that widen upward, like a small whirlwind
        this.drawSpinRing(g, 34, 22, seed + 54, alpha * 0.6);
        this.drawSpinRing(g, 52, 56, seed + 56, alpha * 0.8);
        this.drawSpinRing(g, 76, 96, seed + 58, alpha);
        this.drawArc(g, 14, 80, 76, 0.4, -0.9, 3.8, seed + 60, alpha);
        break;
      }
      case 'flying_spin_kick': {
        this.drawSpinRing(g, 46, 48, seed + 110, alpha * 0.6);
        this.drawSpinRing(g, 74, 84, seed + 112, alpha);
        this.drawArc(g, 12, 78, 76, 0.35, -0.75, 3.8, seed + 114, alpha);
        break;
      }
      case 'heel_drop': {
        this.drawArc(g, 4, 66, 80, -1.5, 0.35, 5, seed + 116, alpha);
        this.drawArc(g, 4, 66, 66, -1.3, 0.2, 2.8, seed + 117, alpha * 0.75);
        this.drawFallLines(g, 118, seed + 118, alpha);
        break;
      }
      case 'hammer_fist':
      case 'flying_elbow': {
        this.drawArc(g, 6, 92, 62, -1.6, 0.45, 5, seed + 122, alpha);
        this.drawArc(g, 6, 92, 49, -1.4, 0.3, 2.8, seed + 123, alpha * 0.75);
        this.drawFallLines(g, 124, seed + 124, alpha);
        break;
      }
      case 'dive_punch': {
        for (const [i, off] of [-14, 0, 14].entries()) {
          this.drawSlash(g, -52 + off, 120 + off, 22 + off, 58 + off, seed + 128 + i * 3, alpha * 0.8);
        }
        break;
      }
      case 'lunge_punch': {
        // Long lines all the way back to where the lunge began
        for (const [i, up] of [104, 90, 66, 42, 18].entries()) {
          SketchGraphics.sketchLine(
            g,
            this.x - f * (120 - i * 12),
            this.y - up,
            this.x - f * (14 + (i % 2) * 14),
            this.y - up,
            this.accentColor,
            i % 2 === 0 ? 3.2 : 2,
            seed + 138 + i * 2,
            alpha * 0.8,
            false,
          );
        }
        this.drawArc(g, 66, 96, 24, -0.9, 0.9, 3.6, seed + 150, alpha);
        break;
      }
      case 'reverse_punch': {
        this.drawPushLines(g, pose.backHand, 48, seed + 152, alpha);
        this.drawArc(g, 58, 78, 30, -0.95, 0.95, 5, seed + 156, alpha);
        this.drawArc(g, 72, 78, 30, -0.7, 0.7, 2.8, seed + 157, alpha * 0.7);
        break;
      }
      case 'knife_hand': {
        this.drawSlash(g, 14, 126, 86, 108, seed + 158, alpha);
        break;
      }
      case 'double_punch': {
        this.drawPushLines(g, pose.frontHand, 30, seed + 161, alpha);
        this.drawPushLines(g, pose.backHand, 30, seed + 165, alpha);
        this.drawArc(g, 56, 90, 40, -1, 1, 3.6, seed + 169, alpha);
        break;
      }
      case 'snap_kick': {
        this.drawArc(g, 34, 66, 52, 0.7, -0.45, 3.2, seed + 171, alpha);
        break;
      }
      case 'foot_sweep': {
        this.drawShinSweep(g, 24, 84, 4.4, seed + 173, alpha);
        this.drawShinSweep(g, 24, 68, 2.4, seed + 175, alpha * 0.7);
        break;
      }
      case 'open_slap': {
        this.drawArc(g, 14, 108, 66, 0.75, -0.6, 3.4, seed + 180, alpha);
        break;
      }
      case 'ear_clap': {
        this.drawArc(g, 62, 122, 20, -2.6, -0.4, 3.4, seed + 182, alpha);
        this.drawArc(g, 62, 122, 20, 0.4, 2.6, 3.4, seed + 183, alpha);
        this.drawArc(g, 62, 122, 31, -0.7, 0.7, 2.2, seed + 184, alpha * 0.7);
        break;
      }
      case 'diving_headbutt': {
        this.drawPushLines(g, { x: pose.head.x, y: pose.head.y }, 46, seed + 186, alpha);
        this.drawArc(g, 58, 82, 26, -0.9, 0.9, 4, seed + 190, alpha);
        break;
      }
      case 'cartwheel': {
        // The feet draw a wheel around the body
        this.drawArc(g, 0, 78, 78, -2.7, -0.2, 3.8, seed + 192, alpha);
        this.drawArc(g, 0, 78, 64, -2.4, -0.4, 2.2, seed + 193, alpha * 0.7);
        break;
      }
      case 'crescent_kick': {
        this.drawSpinRing(g, 70, 104, seed + 195, alpha);
        this.drawArc(g, 10, 86, 76, 0.2, -1.1, 3.4, seed + 200, alpha);
        break;
      }
      case 'compass_kick': {
        // One huge tilted circle, drawn by the heel
        this.drawArc(g, 0, 70, 80, 2.4, -0.75, 5, seed + 202, alpha);
        this.drawArc(g, 0, 70, 66, 2.1, -0.65, 2.8, seed + 203, alpha * 0.75);
        break;
      }
      case 'handstand_kick': {
        this.drawArc(g, 8, 74, 72, -1.5, 0.1, 4, seed + 205, alpha);
        this.drawArc(g, 8, 74, 58, -1.2, 0, 2.3, seed + 206, alpha * 0.7);
        break;
      }
      case 'low_spin': {
        this.drawSpinRing(g, 66, 12, seed + 208, alpha);
        break;
      }
      case 'scissor_takedown': {
        this.drawArc(g, 44, 26, 40, -1.1, -0.1, 3.6, seed + 212, alpha);
        this.drawArc(g, 44, 26, 40, 1, 0.1, 3.6, seed + 213, alpha);
        break;
      }
      case 'flip_kick': {
        this.drawArc(g, 0, 78, 78, 1.1, -1.5, 4.4, seed + 215, alpha);
        this.drawArc(g, 0, 78, 64, 0.8, -1.3, 2.4, seed + 216, alpha * 0.7);
        break;
      }
      case 'bow_punch': {
        this.drawPushLines(g, pose.backHand, 58, seed + 220, alpha);
        this.drawArc(g, 68, 86, 28, -0.95, 0.95, 5.4, seed + 224, alpha);
        this.drawArc(g, 82, 86, 28, -0.7, 0.7, 3, seed + 225, alpha * 0.7);
        break;
      }
      case 'cannon_fist': {
        this.drawArc(g, 6, 72, 74, 1.05, -0.95, 5.6, seed + 227, alpha);
        this.drawArc(g, 6, 72, 59, 0.8, -0.8, 3, seed + 228, alpha * 0.75);
        break;
      }
      case 'tiger_claw': {
        // Four claw marks raked down the front
        for (let i = 0; i < 4; i++) {
          this.drawSlash(g, 44 + i * 9, 134 - i * 2, 58 + i * 9, 92 - i * 2, seed + 230 + i * 3, alpha * 0.9);
        }
        break;
      }
      case 'crane_beak': {
        this.drawArc(g, 58, 100, 16, -0.9, 0.9, 3, seed + 244, alpha);
        break;
      }
      case 'tiger_palms': {
        this.drawArc(g, 42, 82, 40, -1.05, 1.05, 5, seed + 246, alpha);
        this.drawArc(g, 57, 82, 40, -0.85, 0.85, 3.2, seed + 247, alpha * 0.75);
        this.drawArc(g, 72, 82, 40, -0.6, 0.6, 2, seed + 248, alpha * 0.5);
        break;
      }
      case 'low_hammer': {
        this.drawArc(g, 2, 48, 62, -1.3, 0.55, 4.6, seed + 250, alpha);
        break;
      }
      case 'long_hammer': {
        // A full windmill of the arm, from behind and over the top
        this.drawArc(g, 8, 82, 80, -2.7, -0.15, 5.6, seed + 252, alpha);
        this.drawArc(g, 8, 82, 65, -2.3, -0.25, 3, seed + 253, alpha * 0.75);
        break;
      }
      case 'shadow_kick': {
        this.drawPushLines(g, pose.backFoot, 34, seed + 255, alpha);
        break;
      }
      case 'tiger_tail': {
        this.drawPushLines(g, pose.frontFoot, 52, seed + 259, alpha);
        this.drawArc(g, 66, 76, 30, -0.9, 0.9, 5, seed + 263, alpha);
        break;
      }
      case 'crane_wing': {
        this.drawSpinRing(g, 62, 100, seed + 270, alpha);
        this.drawArc(g, 16, 98, 62, 0.45, -0.45, 3.2, seed + 276, alpha);
        break;
      }
      case 'windmill_fist': {
        // Carries on the circle the other arm began
        this.drawArc(g, 8, 84, 78, -2.9, -0.1, 4.8, seed + 278, alpha);
        this.drawArc(g, 8, 84, 64, 2.9, 0.3, 2.6, seed + 279, alpha * 0.7);
        break;
      }
      case 'iron_broom': {
        this.drawSpinRing(g, 72, 10, seed + 281, alpha);
        this.drawShinSweep(g, 14, 86, 3.4, seed + 286, alpha);
        break;
      }
      case 'butterfly_kick': {
        // Two wings, one for each leg
        this.drawArc(g, -4, 84, 70, -2.6, -0.2, 4.2, seed + 288, alpha);
        this.drawArc(g, 6, 60, 70, -2.2, 0.1, 3, seed + 289, alpha * 0.75);
        break;
      }
      case 'donkey_kick': {
        this.drawPushLines(g, pose.frontFoot, 46, seed + 290, alpha);
        this.drawPushLines(g, pose.backFoot, 46, seed + 294, alpha);
        this.drawArc(g, 64, 80, 36, -0.95, 0.95, 5, seed + 298, alpha);
        break;
      }
      case 'jump_back_kick': {
        this.drawSpinRing(g, 42, 60, seed + 300, alpha * 0.7);
        this.drawPushLines(g, pose.frontFoot, 44, seed + 304, alpha);
        this.drawArc(g, 64, 86, 34, -0.85, 0.85, 4, seed + 308, alpha);
        break;
      }
      case 'wheel_kick': {
        this.drawArc(g, 6, 66, 90, -2.3, -0.3, 4.6, seed + 310, alpha);
        this.drawArc(g, 6, 66, 74, -2, -0.3, 2.6, seed + 312, alpha * 0.7);
        break;
      }
      case 'spin_axe_kick': {
        this.drawSpinRing(g, 50, 70, seed + 314, alpha * 0.6);
        this.drawArc(g, 10, 74, 78, -1.45, 0, 5, seed + 318, alpha);
        break;
      }
      case 'spin_sweep': {
        this.drawSpinRing(g, 74, 10, seed + 320, alpha);
        break;
      }
      case 'spin_low_kick': {
        this.drawSpinRing(g, 66, 40, seed + 324, alpha);
        this.drawArc(g, 24, 44, 58, -0.45, 0.4, 3.4, seed + 328, alpha);
        break;
      }
      case 'back_kick': {
        this.drawSpinRing(g, 40, 84, seed + 59, alpha * 0.7);
        this.drawPushLines(g, pose.frontFoot, 40, seed + 63, alpha);
        this.drawArc(g, 62, 80, 34, -0.85, 0.85, 3.6, seed + 67, alpha);
        break;
      }
      case 'hook_kick': {
        this.drawSpinRing(g, 74, 116, seed + 68, alpha);
        this.drawArc(g, 16, 90, 78, 0.05, -1.3, 3.2, seed + 72, alpha * 0.85);
        break;
      }
      case 'two_hand_push': {
        // Two flat fronts of air rolling off the palms
        this.drawArc(g, 44, 92, 36, -1, 1, 4, seed + 74, alpha);
        this.drawArc(g, 58, 92, 36, -0.8, 0.8, 2.6, seed + 75, alpha * 0.75);
        this.drawArc(g, 72, 92, 36, -0.6, 0.6, 1.8, seed + 76, alpha * 0.5);
        break;
      }
      case 'quick_push': {
        this.drawArc(g, 48, 92, 24, -0.9, 0.9, 3, seed + 77, alpha);
        break;
      }
      case 'shoulder_push': {
        this.drawArc(g, 40, 108, 34, -1.6, 0.9, 3.6, seed + 78, alpha);
        this.drawArc(g, 40, 108, 24, -1.3, 0.6, 2.2, seed + 79, alpha * 0.7);
        break;
      }
      case 'arm_pull': {
        this.drawPullLines(g, seed + 80, alpha);
        break;
      }
      case 'body_punch': {
        this.drawPushLines(g, pose.backHand, 34, seed + 84, alpha);
        this.drawArc(g, 56, 80, 26, -0.9, 0.9, 3.4, seed + 88, alpha);
        break;
      }
      case 'quick_kick': {
        this.drawArc(g, 30, 74, 58, 0.45, -0.4, 3, seed + 89, alpha);
        break;
      }
      case 'quick_high_kick': {
        this.drawArc(g, 24, 88, 66, 0.1, -0.85, 3, seed + 90, alpha);
        break;
      }
    }
  }

  /** A swoosh around a point `ahead` of the fighter and `up` from the ground. */
  private drawArc(
    g: Phaser.GameObjects.Graphics,
    ahead: number,
    up: number,
    radius: number,
    from: number,
    to: number,
    thickness: number,
    seed: number,
    alpha: number,
  ): void {
    const f = this.fighter.facing;
    SketchGraphics.sketchArc(
      g,
      this.x + f * ahead,
      this.y - up,
      radius,
      mirrorAngle(from, f),
      mirrorAngle(to, f),
      this.accentColor,
      thickness,
      seed,
      alpha,
    );
  }

  /** Straight lines running along a thrusting kick, once the leg is out. */
  private drawPushLines(
    g: Phaser.GameObjects.Graphics,
    foot: Vec2,
    startAhead: number,
    seed: number,
    alpha: number,
  ): void {
    const f = this.fighter.facing;
    const reach = (foot.x - this.x) * f;
    if (reach < startAhead + 16) {
      return;
    }
    for (const [i, dy] of [-9, 0, 9].entries()) {
      const inset = Math.abs(dy);
      SketchGraphics.sketchLine(
        g,
        this.x + f * (startAhead + inset),
        foot.y + dy,
        this.x + f * (reach - 10 - inset),
        foot.y + dy,
        this.accentColor,
        2.6,
        seed + i,
        alpha,
        false,
      );
    }
  }

  /** Lines hanging in the air above someone dropping fast. */
  private drawFallLines(g: Phaser.GameObjects.Graphics, up: number, seed: number, alpha: number): void {
    for (const [i, dx] of [-20, -4, 12].entries()) {
      const x = this.x + this.fighter.facing * dx;
      SketchGraphics.sketchLine(
        g, x, this.y - up - 46 + i * 6, x, this.y - up - 12 + i * 8,
        this.accentColor, 2.4, seed + i, alpha * 0.7, false,
      );
    }
  }

  /** A straight cut between two points, each given as distance ahead and height. */
  private drawSlash(
    g: Phaser.GameObjects.Graphics,
    fromAhead: number,
    fromUp: number,
    toAhead: number,
    toUp: number,
    seed: number,
    alpha: number,
  ): void {
    const f = this.fighter.facing;
    for (const [i, dy] of [0, 7].entries()) {
      SketchGraphics.sketchLine(
        g,
        this.x + f * (fromAhead + i * 10),
        this.y - fromUp + dy,
        this.x + f * (toAhead - i * 8),
        this.y - toUp + dy,
        this.accentColor,
        i === 0 ? 4 : 2,
        seed + i,
        alpha,
        false,
      );
    }
  }

  /** The flat path of a leg swung round from behind, rising to the height it lands at. */
  private drawShinSweep(
    g: Phaser.GameObjects.Graphics,
    up: number,
    radius: number,
    thickness: number,
    seed: number,
    alpha: number,
  ): void {
    const f = this.fighter.facing;
    const points = Array.from({ length: 13 }, (_, step) => {
      const share = step / 12;
      const angle = Math.PI * (0.95 - share * 1.12);
      return {
        x: this.x + f * (8 + Math.cos(angle) * radius),
        y: this.y - lerp(up * 0.35, up, share) + Math.sin(angle) * radius * 0.3,
      };
    });
    SketchGraphics.sketchPolyline(g, points, this.accentColor, thickness, seed, alpha, false, false);
  }

  /** What's left of the grip on an opponent, as a shrinking arc over both heads. */
  private drawHoldGrip(g: Phaser.GameObjects.Graphics, grip: number, seed: number): void {
    const half = 0.75 * grip;
    if (half < 0.04) {
      return;
    }
    const middle = -Math.PI / 2;
    SketchGraphics.sketchArc(
      g,
      this.x + this.fighter.facing * 28,
      this.y - 112,
      44,
      middle - half,
      middle + half,
      grip < 0.35 ? 0xdc2626 : 0xd97706,
      4,
      seed,
      0.9,
    );
  }

  /** True while held, as opposed to being thrown or knocked away. */
  private get isInHold(): boolean {
    const { move } = this.fighter.grapplePose;
    return this.fighter.heldBy !== null && (move === null || GRAPPLE_MOVES[move].keepsHold === true);
  }

  /** Lines dragged back toward the body, thinning out where they started. */
  private drawPullLines(g: Phaser.GameObjects.Graphics, seed: number, alpha: number): void {
    const f = this.fighter.facing;
    for (const [i, up] of [116, 104, 92].entries()) {
      const near = 34 + i * 5;
      const far = 84 - i * 6;
      const tip = { x: this.x + f * near, y: this.y - up };
      SketchGraphics.sketchLine(
        g, tip.x, tip.y, this.x + f * far, tip.y, this.accentColor, 2.6, seed + i, alpha, false,
      );
      for (const dy of [-5, 5]) {
        SketchGraphics.sketchLine(
          g, tip.x, tip.y, tip.x + f * 8, tip.y + dy, this.accentColor, 2.2, seed + 5 + i, alpha, false,
        );
      }
    }
  }

  /** Gold wind behind a fighter whose auto combo is landing, stronger on the last move. */
  private drawComboWind(g: Phaser.GameObjects.Graphics, isFinisher: boolean, seed: number): void {
    const f = this.fighter.facing;
    const count = isFinisher ? 6 : 4;
    for (let i = 0; i < count; i++) {
      const y = this.y - 126 + i * (isFinisher ? 21 : 28);
      const start = 26 + ((i * 37) % 22);
      SketchGraphics.sketchLine(
        g,
        this.x - f * (start + (isFinisher ? 62 : 38)),
        y,
        this.x - f * start,
        y,
        i % 2 === 0 ? 0xd97706 : this.accentColor,
        isFinisher ? 3 : 2.2,
        seed + i * 3,
        0.8,
        false,
      );
    }
  }

  /**
   * Computes all 11+ articulated joints in facing-local coordinates (+X = forward, +Y = down from feet)
   * using 2-segment analytic IK with shortened torso (~38px spine) and lengthened limbs (29/29 arms, 33/33 legs),
   * then mirrors to world space.
   */
  /** How far a spinning strike has turned: 1 faces the opponent and -1 faces away. */
  private spinTurn(): number {
    const attack = this.fighter.currentAttack;
    if (!attack || !SPINNING_STRIKES.has(attack.kind)) {
      return 1;
    }
    const windup = attack.elapsedMs / ATTACK_SPECS[attack.kind].startupMs;
    const halfTurns = attack.kind === 'tornado_kick' || attack.kind === 'flying_spin_kick' ? 2 : 1.7;
    return windup < 1 ? Math.cos(windup * Math.PI * halfTurns) : 1;
  }

  /** Two loose ellipses around the body, at the height of a spinning strike. */
  private drawSpinRing(
    g: Phaser.GameObjects.Graphics,
    radius: number,
    height: number,
    seed: number,
    alpha: number,
  ): void {
    const f = this.fighter.facing;
    for (const [i, scale] of [1, 0.78].entries()) {
      const points = Array.from({ length: 15 }, (_, step) => {
        // Starts beside the fist and trails away behind the body
        const angle = 0.35 + (step / 14) * Math.PI * (1.6 - i * 0.35);
        return {
          x: this.x + f * (10 + Math.cos(angle) * radius * scale),
          y: this.y - height + Math.sin(angle) * radius * scale * 0.24,
        };
      });
      SketchGraphics.sketchPolyline(
        g,
        points,
        this.accentColor,
        3.2 - i,
        seed + i * 5,
        alpha,
        false,
        false,
      );
    }
  }

  private guardShape(): GuardShape {
    const against = this.fighter.guardAgainst;
    const pose = against ? guardPoseFor(against.kind) : 'high_arms';
    return this.fighter.isCrouching ? crouchingGuard(pose) : STANDING_GUARDS[pose];
  }

  private computeWorldPose(): SkeletonJoints {
    const t = this.fighter.currentTimeMs * 0.001;
    let hipX = 0;
    let hipY = -62;
    let shoulderX = 3;
    let shoulderY = -100;
    let headOffsetX = 2;
    let headOffsetY = -20;

    const armJitter =
      this.fighter.hobbles.armHurtMs > 0 ? Math.sin(this.fighter.currentTimeMs * 0.045) * 2.2 : 0;

    let frontHandTarget: Vec2 = { x: 27, y: -101 + armJitter };
    let backHandTarget: Vec2 = { x: 11, y: -107 };
    let frontFootTarget: Vec2 = { x: 17, y: 0 };
    let backFootTarget: Vec2 = { x: -16, y: 0 };

    // Positive elbowBend = natural downward/backward elbow; negative kneeBend = natural forward knee
    let frontElbowBend: 1 | -1 = 1;
    let backElbowBend: 1 | -1 = 1;
    let frontKneeBend: 1 | -1 = -1;
    let backKneeBend: 1 | -1 = -1;

    let spinAngleRad = 0;
    let spinPivot: Vec2 = { x: 0, y: -62 };
    let clampAboveFloor = false;

    switch (this.fighter.action) {
      case 'idle': {
        const bounce = Math.sin(t * 6.4 + this.fighterSeedOffset) * 2.0;
        const sway = Math.cos(t * 3.2 + this.fighterSeedOffset) * 1.5;
        const limpDip = this.fighter.hobbles.limpMs > 0 ? 3.5 : 0;
        hipX = sway;
        hipY = -61 + bounce + limpDip;
        shoulderX = 4 + sway * 1.1;
        shoulderY = -99 + bounce * 1.1 + limpDip;
        frontHandTarget = { x: 28 + sway, y: -101 + bounce * 1.2 + armJitter + limpDip };
        backHandTarget = { x: 12 + sway, y: -107 + bounce + limpDip };
        frontFootTarget = { x: 17, y: this.fighter.hobbles.limpMs > 0 ? -2 : 0 };
        backFootTarget = { x: -16, y: 0 };
        if (this.fighter.style === 'street') {
          // Hunched forward with loose, rolling fists
          const roll = Math.sin(t * 5.2 + this.fighterSeedOffset) * 3;
          shoulderX += 5;
          shoulderY += 3;
          headOffsetX = 5;
          frontHandTarget = { x: 33 + sway, y: -94 + roll + armJitter + limpDip };
          backHandTarget = { x: 17 + sway, y: -98 - roll + limpDip };
        } else if (this.fighter.style === 'muay_thai') {
          // Upright with a high guard, the front foot tapping, ready to teep
          const tap = Math.max(0, Math.sin(t * 6.4 + this.fighterSeedOffset));
          hipX = -4 + sway * 0.4;
          hipY = -63 + limpDip;
          shoulderX = -1 + sway * 0.6;
          shoulderY = -101 + tap * 1.5 + limpDip;
          headOffsetX = 1;
          frontHandTarget = { x: 24 + sway, y: -121 + tap * 2 + armJitter + limpDip };
          backHandTarget = { x: 13 + sway, y: -117 - tap * 2 + limpDip };
          frontFootTarget = { x: 14, y: limpDip > 0 ? -2 : -tap * 9 };
          backFootTarget = { x: -14, y: 0 };
        } else if (this.fighter.style === 'karate') {
          // Deep and dead still, one hand out in front and the other fist at the hip
          const breath = Math.sin(t * 2.1 + this.fighterSeedOffset) * 0.8;
          hipX = -2;
          hipY = -50 + limpDip;
          shoulderX = -1;
          shoulderY = -89 + breath + limpDip;
          headOffsetX = 2;
          frontHandTarget = { x: 40, y: -88 + breath + armJitter + limpDip };
          backHandTarget = { x: 8, y: -62 + breath + limpDip };
          frontFootTarget = { x: 27, y: limpDip > 0 ? -2 : 0 };
          backFootTarget = { x: -33, y: 0 };
        } else if (this.fighter.style === 'kung_fu') {
          // Both hands keep circling, one up as the other goes down, while the weight rolls from
          // a light front foot into a deep bow stance. It sinks further as the moves flow
          const turn = t * 3.3 + this.fighterSeedOffset;
          const lean = Math.sin(turn);
          const sink = this.fighter.isRooted ? 7 : this.fighter.momentum * 3;
          hipX = lean * 10;
          hipY = -49 + sink - Math.cos(turn * 2) * 2 + limpDip;
          shoulderX = lean * 14 + 2;
          shoulderY = -87 + sink - Math.cos(turn * 2) * 1.5 + limpDip;
          headOffsetX = 2 + lean * 2;
          frontHandTarget = {
            x: 46 + Math.cos(turn) * 16 + lean * 8,
            y: -92 + Math.sin(turn) * 25 + sink + armJitter + limpDip,
          };
          backHandTarget = {
            x: -4 - Math.cos(turn) * 27 + lean * 8,
            y: -84 - Math.sin(turn) * 26 + sink + limpDip,
          };
          frontFootTarget = { x: 29 + lean * 7, y: limpDip > 0 ? -2 : -Math.max(0, -lean) * 6 };
          backFootTarget = { x: -33 + Math.min(0, lean) * 3, y: 0 };
        } else if (this.fighter.style === 'capoeira') {
          // The ginga: the legs keep trading places while the opposite arm guards the face
          const step = (Math.sin(t * 4.4 + this.fighterSeedOffset) + 1) / 2;
          const side = step * step * (3 - 2 * step);
          const passing = 1 - Math.abs(side * 2 - 1);
          const drop = (1 - passing) * 7;
          hipX = lerp(-7, 5, side);
          hipY = -58 + drop + limpDip;
          shoulderX = lerp(3, 13, side);
          shoulderY = -94 + drop + limpDip;
          headOffsetX = 4;
          frontHandTarget = { x: lerp(40, 2, side), y: lerp(-104, -62, side) + drop + armJitter };
          backHandTarget = { x: lerp(-24, 38, side), y: lerp(-64, -104, side) + drop };
          frontFootTarget = { x: lerp(-42, 23, side), y: -passing * 5 };
          backFootTarget = { x: lerp(20, -40, side), y: 0 };
        } else if (this.fighter.style === 'boxing') {
          // Light on the toes, chin tucked behind both gloves
          const step = limpDip > 0 ? 0 : Math.abs(Math.sin(t * 6 + this.fighterSeedOffset)) * 4;
          const roll = Math.sin(t * 3 + this.fighterSeedOffset) * 3;
          hipX = -2;
          hipY = -58 - step + limpDip;
          shoulderX = 5 + roll;
          shoulderY = -94 - step + limpDip;
          headOffsetX = 5;
          headOffsetY = -18;
          frontHandTarget = { x: 32 + roll, y: -108 - step + armJitter + limpDip };
          backHandTarget = { x: 18 + roll, y: -103 - step * 1.3 + limpDip };
          frontFootTarget = { x: 20, y: limpDip > 0 ? -2 : -step * 0.5 };
          backFootTarget = { x: -20, y: -step };
        } else {
          // Side-on and wide, hands low, hopping on both feet
          const hop = limpDip > 0 ? 0 : Math.abs(Math.sin(t * 7.2 + this.fighterSeedOffset)) * 7;
          hipX = -3;
          hipY = -57 - hop + limpDip;
          shoulderX = -7;
          shoulderY = -95 - hop + limpDip;
          headOffsetX = 2;
          frontHandTarget = { x: 21, y: -70 - hop * 1.3 + armJitter + limpDip };
          backHandTarget = { x: 6, y: -80 - hop * 1.2 + limpDip };
          frontFootTarget = { x: 23, y: limpDip > 0 ? -2 : -hop * 0.8 };
          backFootTarget = { x: -25, y: -hop * 0.8 };
          if (this.fighter.isLegRaised) {
            // The knee stays up, ready for the next kick
            shoulderX = -10;
            frontFootTarget = RAISED_FOOT;
            backFootTarget = { x: -5, y: -hop * 0.4 };
          }
        }
        break;
      }

      case 'walk': {
        const localDir = this.fighter.vx * this.fighter.facing >= 0 ? 1 : -1;
        const rawSin = Math.sin(this.fighter.walkPhase);
        const isLimping = this.fighter.hobbles.limpMs > 0;
        const stride = isLimping ? (rawSin > 0 ? rawSin * 0.62 : rawSin * 1.05) : rawSin;
        const liftFront =
          Math.max(0, Math.cos(this.fighter.walkPhase)) * (isLimping ? 5.5 : 11);
        const liftBack =
          Math.max(0, -Math.cos(this.fighter.walkPhase)) * (isLimping ? 12.5 : 11);
        const bob = isLimping
          ? Math.max(0, rawSin) * 7.2 + 1.5
          : Math.abs(rawSin) * 3.0;

        hipX = localDir * 2;
        hipY = -61 + bob;
        shoulderX = localDir * (isLimping ? 10 : 7);
        shoulderY = -99 + bob;
        headOffsetX = localDir * 3;

        frontFootTarget = { x: 3 + stride * 19, y: -liftFront };
        backFootTarget = { x: -3 - stride * 19, y: -liftBack };
        frontHandTarget = { x: 26 - stride * 6 + localDir * 3, y: -100 + bob + armJitter };
        backHandTarget = { x: 11 + stride * 6 + localDir * 2, y: -106 + bob };
        if (this.fighter.style === 'street') {
          shoulderX += 4;
          headOffsetX += 2;
          frontHandTarget = { x: 31 - stride * 8, y: -93 + bob + armJitter };
          backHandTarget = { x: 14 + stride * 8, y: -95 + bob };
        } else if (this.fighter.style === 'muay_thai') {
          // Short, flat steps under a guard that never drops
          shoulderX = localDir * 2;
          frontFootTarget = { x: 9 + stride * 12, y: -liftFront * 0.9 };
          backFootTarget = { x: -9 - stride * 12, y: -liftBack * 0.7 };
          frontHandTarget = { x: 24, y: -120 + bob + armJitter };
          backHandTarget = { x: 13, y: -116 + bob };
        } else if (this.fighter.style === 'karate') {
          // Glides low without bobbing
          hipY = -53 + (isLimping ? bob : 0);
          shoulderX = localDir * 3;
          shoulderY = -91 + (isLimping ? bob : 0);
          frontFootTarget = { x: 14 + stride * 15, y: -liftFront * 0.4 };
          backFootTarget = { x: -18 - stride * 15, y: -liftBack * 0.4 };
          frontHandTarget = { x: 40, y: -89 + armJitter };
          backHandTarget = { x: 9, y: -65 };
        } else if (this.fighter.style === 'kung_fu') {
          // Glides low, the hands still circling with each step
          hipY = -51 + bob * 0.6;
          shoulderX = localDir * 4 + rawSin * 4;
          shoulderY = -89 + bob * 0.6;
          frontFootTarget = { x: 14 + stride * 20, y: -liftFront * 0.6 };
          backFootTarget = { x: -16 - stride * 20, y: -liftBack * 0.6 };
          frontHandTarget = {
            x: 46 + Math.cos(this.fighter.walkPhase) * 16,
            y: -92 + rawSin * 25 + armJitter,
          };
          backHandTarget = {
            x: -4 - Math.cos(this.fighter.walkPhase) * 27,
            y: -84 - rawSin * 26,
          };
        } else if (this.fighter.style === 'capoeira') {
          // Travels in the same swaying steps, low, with the arms swinging across
          const cross = (rawSin + 1) / 2;
          hipY = -54 + bob;
          shoulderX = localDir * 5 + rawSin * 4;
          shoulderY = -90 + bob;
          frontFootTarget = { x: lerp(-34, 28, cross), y: -liftFront * 0.6 };
          backFootTarget = { x: lerp(26, -36, cross), y: -liftBack * 0.6 };
          frontHandTarget = { x: lerp(38, 4, cross), y: lerp(-104, -66, cross) + bob + armJitter };
          backHandTarget = { x: lerp(-20, 38, cross), y: lerp(-66, -104, cross) + bob };
        } else if (this.fighter.style === 'boxing') {
          // Short shuffling steps that never cross
          shoulderX = 4 + localDir * 3;
          shoulderY = -95 + bob;
          headOffsetX = 5;
          headOffsetY = -18;
          frontFootTarget = { x: 18 + stride * 9, y: -liftFront * 0.5 };
          backFootTarget = { x: -18 + stride * 9, y: -liftBack * 0.5 };
          frontHandTarget = { x: 32, y: -109 + bob + armJitter };
          backHandTarget = { x: 18, y: -104 + bob };
        } else if (!isLimping) {
          // Both feet leave the ground together, so it skips instead of walking
          const skip = Math.abs(rawSin) * 9;
          hipY = -57 - skip;
          shoulderX = -5 + localDir * 3;
          shoulderY = -95 - skip;
          frontFootTarget = { x: 20 + rawSin * 5, y: -skip * 0.9 };
          backFootTarget = { x: -22 + rawSin * 5, y: -skip * 0.9 };
          frontHandTarget = { x: 21, y: -72 - skip * 1.2 + armJitter };
          backHandTarget = { x: 6, y: -82 - skip * 1.1 };
        }
        if (this.fighter.isLegRaised) {
          // Hops along on the back foot
          frontFootTarget = RAISED_FOOT;
          backFootTarget = { x: -5 + rawSin * 3, y: -Math.abs(rawSin) * 6 };
          shoulderX = -9;
        }
        break;
      }

      case 'crouch': {
        const breathe = Math.sin(t * 6) * 1.1;
        hipX = -3;
        hipY = -34 + breathe;
        shoulderX = 7;
        shoulderY = -55 + breathe;
        headOffsetX = 5;
        headOffsetY = -15;
        frontFootTarget = { x: 22, y: 0 };
        backFootTarget = { x: -19, y: 0 };
        frontHandTarget = { x: 28, y: -58 + breathe };
        backHandTarget = { x: 15, y: -62 + breathe };
        break;
      }

      case 'block': {
        const recoil = this.fighter.blockFlashMs > 0 ? -4 : 0;
        const from = this.fighter.isCrouching ? crouchingGuard('high_arms') : STANDING_GUARDS.high_arms;
        const to = this.guardShape();
        const against = this.fighter.guardAgainst;
        // Quick to meet the attack, then back to the usual guard
        const amount = against
          ? clamp(Math.min(against.ageMs / GUARD_RAISE_MS, against.leftMs / GUARD_SETTLE_MS), 0, 1)
          : 0;
        const mix = (a: Vec2, b: Vec2, dx = 0): Vec2 => ({
          x: lerp(a.x, b.x, amount) + dx,
          y: lerp(a.y, b.y, amount),
        });
        ({ x: hipX, y: hipY } = mix(from.hip, to.hip, recoil));
        ({ x: shoulderX, y: shoulderY } = mix(from.shoulder, to.shoulder, recoil));
        ({ x: headOffsetX, y: headOffsetY } = mix(from.headOffset, to.headOffset));
        frontHandTarget = mix(from.frontHand, to.frontHand, recoil);
        backHandTarget = mix(from.backHand, to.backHand, recoil);
        frontFootTarget = mix(from.frontFoot, to.frontFoot);
        backFootTarget = mix(from.backFoot, to.backFoot);
        if (to.elbowsOut && amount > 0.5) {
          frontElbowBend = -1;
          backElbowBend = -1;
        }
        break;
      }

      case 'jump': {
        hipX = 0;
        hipY = -63;
        shoulderX = 6;
        shoulderY = -101;
        headOffsetX = 3;
        frontFootTarget = { x: 17, y: -15 };
        backFootTarget = { x: -15, y: -8 };
        frontHandTarget = { x: 28, y: -109 };
        backHandTarget = { x: -9, y: -105 };
        break;
      }

      case 'fall': {
        hipX = -1;
        hipY = -63;
        shoulderX = 4;
        shoulderY = -100;
        frontFootTarget = { x: 21, y: -4 };
        backFootTarget = { x: -19, y: -11 };
        frontHandTarget = { x: 26, y: -115 };
        backHandTarget = { x: -17, y: -113 };
        break;
      }

      case 'backflip': {
        const progress = clamp(1 - this.fighter.stateTimerMs / BACKFLIP_DURATION_MS, 0, 1);
        hipX = -2;
        hipY = -48;
        shoulderX = 4;
        shoulderY = -78;
        headOffsetX = 5;
        headOffsetY = -15;
        frontFootTarget = { x: 16, y: -28 };
        backFootTarget = { x: 8, y: -24 };
        frontHandTarget = { x: 20, y: -56 };
        backHandTarget = { x: 13, y: -60 };
        spinAngleRad = -progress * Math.PI * 2;
        spinPivot = { x: 2, y: -62 };
        break;
      }

      case 'roll': {
        const progress = clamp(1 - this.fighter.stateTimerMs / ROLL_DURATION_MS, 0, 1);
        hipX = -2;
        hipY = -23;
        shoulderX = 4;
        shoulderY = -47;
        headOffsetX = 6;
        headOffsetY = -11;
        frontFootTarget = { x: 15, y: -10 };
        backFootTarget = { x: 7, y: -8 };
        frontHandTarget = { x: 18, y: -34 };
        backHandTarget = { x: 11, y: -38 };
        spinAngleRad = -progress * Math.PI * 2;
        spinPivot = { x: 3, y: -36 };
        clampAboveFloor = true;
        break;
      }

      case 'dodge': {
        const localDodge = this.fighter.dodgeDir * this.fighter.facing;
        hipX = localDodge * 6;
        hipY = -51;
        shoulderX = localDodge * 18;
        shoulderY = -86;
        headOffsetX = localDodge * 6;
        headOffsetY = -18;
        frontFootTarget = { x: 21 - localDodge * 4, y: 0 };
        backFootTarget = { x: -21 - localDodge * 5, y: -3 };
        frontHandTarget = { x: localDodge > 0 ? 32 : 12, y: -89 };
        backHandTarget = { x: localDodge > 0 ? 9 : -11, y: -93 };
        if (this.fighter.styleSpec.slips) {
          // Bends the knees and leans, so the punch goes over the shoulder
          hipY = -44;
          shoulderX = localDodge * 21;
          shoulderY = -75;
          headOffsetX = localDodge * 9;
          headOffsetY = -16;
          frontHandTarget = { x: shoulderX + 18, y: -88 };
          backHandTarget = { x: shoulderX + 9, y: -84 };
        }
        break;
      }

      case 'stunned': {
        const wobble = Math.sin(t * 7.4) * 8.5;
        const dip = Math.cos(t * 14.8) * 2.2;
        hipX = -wobble * 0.35;
        hipY = -57 + dip;
        shoulderX = wobble;
        shoulderY = -95 + dip;
        headOffsetX = wobble * 0.48;
        headOffsetY = -19;
        frontFootTarget = { x: 16, y: 0 };
        backFootTarget = { x: -16, y: 0 };
        frontHandTarget = { x: 15 + wobble * 0.7, y: -68 };
        backHandTarget = { x: -13 + wobble * 0.6, y: -70 };
        break;
      }

      case 'hitstun': {
        const snap = this.fighter.hitFlashMs > 0 ? 1 : 0.65;
        if (this.fighter.stumble !== null) {
          // Tips over the front foot with flailing arms: toward the opponent when pulled, and away
          // when turned, because the fighter then faces the other way
          const flail = Math.sin(t * 26) * 9;
          hipX = 5;
          hipY = -58;
          shoulderX = 27;
          shoulderY = -88;
          headOffsetX = 11;
          headOffsetY = -15;
          frontFootTarget = { x: 24, y: 0 };
          backFootTarget = { x: -27, y: -14 - flail * 0.4 };
          frontHandTarget = { x: 58, y: -84 + flail };
          backHandTarget = { x: -14, y: -112 - flail };
          break;
        }
        hipX = -3 * snap;
        hipY = -59;
        shoulderX = -12 * snap;
        shoulderY = -96;
        headOffsetX = -7 * snap;
        headOffsetY = -19;
        frontFootTarget = { x: 18, y: this.fighter.isGrounded ? 0 : -6 };
        backFootTarget = { x: -15, y: this.fighter.isGrounded ? 0 : -10 };
        frontHandTarget = { x: 15, y: -115 };
        backHandTarget = { x: -25, y: -109 };
        break;
      }

      case 'grapple': {
        const { move, windup, recovery, elapsedMs } = this.fighter.grapplePose;
        const settle = 1 - recovery;
        hipX = 4;
        shoulderX = 12;
        shoulderY = -97;
        headOffsetX = 3;
        frontFootTarget = { x: 20, y: 0 };
        backFootTarget = { x: -20, y: 0 };
        frontHandTarget = { x: 38, y: -106 };
        backHandTarget = { x: 34, y: -92 };
        if (this.fighter.holdGrip !== null) {
          // Both hands behind the neck in Muay Thai, or bunched in the shirt in the other styles,
          // swaying to keep the opponent moving
          const isNeckHold = this.fighter.style === 'muay_thai';
          const sway = Math.sin(this.fighter.currentTimeMs * 0.009) * 3;
          const drive = windup * windup * settle;
          hipX = -2 + sway;
          hipY = -61;
          shoulderX = 9 + sway * 0.4;
          shoulderY = -99;
          headOffsetX = 0;
          frontHandTarget = isNeckHold ? { x: 53, y: -114 } : { x: 53, y: -90 };
          backHandTarget = isNeckHold ? { x: 48, y: -104 } : { x: 48, y: -82 };
          frontFootTarget = { x: 13, y: 0 };
          backFootTarget = { x: -22, y: 0 };
          if (move === 'clinch_knee') {
            // Steps the leg far back, then the hips throw the knee up into the ribs
            const load = Math.sin(Math.min(1, windup / 0.7) * Math.PI) * (1 - drive);
            hipX = -8 * load + 24 * drive;
            hipY = -61 - drive * 6;
            shoulderX = 12 - drive * 11;
            backFootTarget = { x: lerp(-24 - load * 16, 26, drive), y: lerp(0, -46, drive) };
            frontFootTarget = { x: 7, y: -drive * 3 };
            if (isNeckHold) {
              frontHandTarget = { x: 50, y: lerp(-114, -100, drive) };
              backHandTarget = { x: 46, y: lerp(-104, -92, drive) };
            }
          } else if (move === 'clinch_elbow') {
            // One hand keeps the neck while the other elbow comes over the top
            const lift = Math.sin(Math.min(1, windup) * Math.PI) * 12;
            shoulderX = 9 + drive * 19;
            frontHandTarget = { x: lerp(26, 30, drive), y: lerp(-122, -124, drive) - lift };
            frontElbowBend = 1;
          } else if (move === 'elbow_spike') {
            // Goes right up on the toes, then drops the elbow on the back of the head
            const raise = Math.min(1, windup / 0.6);
            const drop = clamp((windup - 0.6) / 0.4, 0, 1) * settle;
            hipY = -61 - raise * 9 * settle + drop * 15;
            shoulderX = 9 + drop * 22;
            shoulderY = -99 - raise * 9 * settle + drop * 16;
            frontHandTarget = { x: lerp(lerp(40, 14, raise), 40, drop), y: lerp(lerp(-114, -158, raise), -72, drop) };
            frontElbowBend = drop > 0 ? -1 : 1;
            backFootTarget = { x: -22, y: -raise * 8 * (1 - drop) };
          } else if (move === 'face_knee') {
            // Hauls the head right down while the knee comes up to meet it
            const load = Math.sin(Math.min(1, windup / 0.7) * Math.PI) * (1 - drive);
            hipX = -10 * load + 22 * drive;
            hipY = -61 - drive * 10;
            shoulderX = 12 - drive * 16;
            frontFootTarget = { x: 6, y: -drive * 7 };
            backFootTarget = { x: lerp(-24 - load * 18, 34, drive), y: lerp(0, -58, drive) };
            frontHandTarget = { x: 50, y: lerp(-114, -88, drive) };
            backHandTarget = { x: 46, y: lerp(-104, -82, drive) };
          } else if (move === 'headbutt') {
            // Rears back, then snaps the forehead forward
            const back = Math.sin(Math.min(1, windup / 0.65) * Math.PI) * 16;
            const snap = clamp((windup - 0.65) / 0.35, 0, 1) * settle;
            shoulderX = 9 - back + snap * 21;
            headOffsetX = -back * 0.7 + snap * 15;
            headOffsetY = -20 + snap * 7;
          } else if (move === 'gut_punch') {
            // One hand keeps the shirt while the other digs in low
            const load = Math.sin(Math.min(1, windup) * Math.PI) * 22;
            hipX = drive * 8;
            hipY = -61 + drive * 8;
            shoulderX = 9 + drive * 11;
            shoulderY = -99 + drive * 13;
            backHandTarget = { x: lerp(2 - load, 58, drive), y: lerp(-78, -72, drive) };
          } else if (move === 'palm_strike') {
            // The heel of the hand goes up under the chin
            const load = Math.sin(Math.min(1, windup) * Math.PI) * 20;
            hipX = drive * 8;
            shoulderX = 9 + drive * 13;
            backHandTarget = { x: lerp(4 - load, 66, drive), y: lerp(-84, -119, drive) };
          }
        } else if (move === 'spin_pull') {
          // Hauls one shoulder across the body and lets go
          const pull = clamp((windup - 0.2) / 0.8, 0, 1) * settle;
          hipX = -pull * 7;
          shoulderX = lerp(12, -8, pull);
          frontHandTarget = { x: lerp(52, 14, pull), y: lerp(-98, -84, pull) };
          backHandTarget = { x: lerp(46, 70, pull), y: lerp(-90, -102, pull) };
          backFootTarget = { x: lerp(-20, -36, pull), y: 0 };
        } else if (move === 'chin_kick') {
          // Leans away and sends the foot straight up between them
          const lift = clamp((windup - 0.35) / 0.65, 0, 1) * settle;
          const tuck = clamp(windup / 0.35, 0, 1) * (1 - lift) * settle;
          hipX = lift * 7;
          hipY = -61 - lift * 5;
          shoulderX = lerp(12, -20, lift);
          shoulderY = lerp(-97, -90, lift);
          headOffsetX = lerp(3, -9, lift);
          frontFootTarget = { x: lerp(20, 44, lift), y: -tuck * 40 - lift * 118 };
          backFootTarget = { x: lerp(-20, 2, lift), y: 0 };
          frontHandTarget = { x: lerp(46, -14, lift), y: lerp(-94, -64, lift) };
          backHandTarget = { x: lerp(42, -40, lift), y: lerp(-86, -70, lift) };
        } else if (move === 'trip') {
          // Steps in beside them, pushes the chest one way and hooks the leg the other
          const step = clamp(windup / 0.45, 0, 1) * settle;
          const hook = clamp((windup - 0.45) / 0.35, 0, 1) * settle;
          hipX = lerp(4, 16, step);
          hipY = -60 + step * 3;
          shoulderX = lerp(12, 32, step);
          shoulderY = lerp(-97, -89, hook);
          frontHandTarget = { x: lerp(46, 74, hook), y: lerp(-98, -76, hook) };
          backHandTarget = { x: lerp(42, 68, hook), y: lerp(-90, -66, hook) };
          frontFootTarget = { x: lerp(20, 12, step), y: 0 };
          backFootTarget = { x: lerp(lerp(-20, 70, step), 20, hook), y: -Math.sin(step * Math.PI) * 16 - hook * 14 };
        } else if (move === 'down_punch') {
          // Drops to one knee over them, draws the fist back to the ear, and drives it down once
          const kneel = clamp(elapsedMs / GROUND_APPROACH_MS.down_punch, 0, 1) * settle;
          const punch = clamp((windup - 0.86) / 0.14, 0, 1) * settle;
          const chamber = clamp((windup - 0.4) / 0.3, 0, 1) * (1 - punch) * settle;
          hipX = lerp(4, 10, kneel);
          hipY = lerp(-60, -40, kneel);
          shoulderX = lerp(12, 14 + punch * 20 - chamber * 6, kneel);
          shoulderY = lerp(-97, -78 + punch * 15, kneel);
          headOffsetX = 6;
          frontFootTarget = { x: lerp(20, 34, kneel), y: 0 };
          backFootTarget = { x: lerp(-20, -22, kneel), y: 0 };
          frontHandTarget = { x: lerp(30, 38 - punch * 24, kneel), y: lerp(-100, -46 - punch * 24, kneel) };
          backHandTarget = {
            x: lerp(14, 4 - chamber * 16 + punch * 56, kneel),
            y: lerp(-104, -84 - chamber * 22 + punch * 58, kneel),
          };
        } else if (move === 'shove') {
          // Both palms into the chest
          const push = clamp((windup - 0.35) / 0.65, 0, 1) * settle;
          hipX = 4 + push * 8;
          shoulderX = 2 + push * 22;
          frontHandTarget = { x: lerp(22, 80, push), y: -97 };
          backHandTarget = { x: lerp(16, 76, push), y: -88 };
          frontFootTarget = { x: 20 + push * 10, y: 0 };
        } else if (move === 'clinch_dump') {
          // Lock up behind the neck, turn, and pull them down past the hip
          const turn = clamp((windup - 0.3) / 0.6, 0, 1) * settle;
          const dip = Math.sin(Math.min(1, windup / 0.35) * Math.PI) * 6;
          hipX = lerp(4, -8, turn);
          hipY = -60 + dip + turn * 6;
          shoulderX = lerp(12, 24, turn);
          shoulderY = -97 + dip + turn * 14;
          headOffsetX = lerp(3, 9, turn);
          headOffsetY = lerp(-20, -16, turn);
          frontHandTarget = { x: lerp(40, 66, turn), y: lerp(-112, -46, turn) };
          backHandTarget = { x: lerp(36, 54, turn), y: lerp(-102, -36, turn) };
          backFootTarget = { x: lerp(-20, -34, turn), y: 0 };
        } else if (move === 'knee') {
          const drive = windup * windup * settle;
          hipX = 4 + drive * 9;
          hipY = -62;
          shoulderX = 12 - drive * 10;
          frontFootTarget = { x: lerp(20, 17, drive), y: lerp(0, -40, drive) };
          frontHandTarget = { x: 40, y: lerp(-106, -92, drive) };
          backHandTarget = { x: 36, y: lerp(-92, -84, drive) };
        } else if (move === 'suplex') {
          // Hugs them around the waist, arches over backward with them, and lands flat on the back
          const grip = clamp(windup / 0.28, 0, 1);
          const { flight, risePx } = throwFlight(move, windup);
          const arch = flight * flight * (3 - 2 * flight);
          const rise = clamp((recovery - GET_UP_AT) / (1 - GET_UP_AT), 0, 1);
          const down = arch * (1 - rise);
          const lean = lerp(0.35 * grip, -Math.PI * 0.5, arch) * (1 - rise);
          hipX = lerp(4 + grip * 8, -6, down);
          hipY = -60 + grip * 9 * (1 - down) - Math.sin(flight * Math.PI) * 8 + 47 * down * down;
          shoulderX = hipX + Math.sin(lean) * 37;
          shoulderY = hipY - Math.cos(lean) * 37;
          headOffsetX = Math.sin(lean * 1.12) * 19;
          headOffsetY = Math.min(-3, -Math.cos(lean * 1.12) * 19);
          frontFootTarget = { x: lerp(24, 42, down * down), y: -Math.sin(flight * Math.PI) * 5 };
          backFootTarget = { x: lerp(-14, 30, down * down), y: 0 };
          // The arms stay around them until they land
          const heldX = lerp(HOLD.gapPx, THROW_PATHS.suplex.landsPx, flight) - 6;
          const letGo = clamp(recovery / 0.35, 0, 1);
          frontHandTarget = {
            x: lerp(heldX, shoulderX + 24, letGo),
            y: lerp(Math.min(-6, -66 - risePx), shoulderY + 10 * rise, letGo),
          };
          backHandTarget = {
            x: lerp(heldX - 5, shoulderX + 14, letGo),
            y: lerp(Math.min(-4, -58 - risePx), shoulderY + 4 * rise, letGo),
          };
        } else if (move === 'hip_throw') {
          // Turns in, backs the hip under them, and folds forward so that they roll across it
          const load = clamp(windup / 0.34, 0, 1) * settle;
          const fold = clamp((windup - 0.34) / 0.5, 0, 1) * settle;
          hipX = lerp(0, -14, load) + fold * 6;
          hipY = -60 + load * 13 - fold * 5;
          shoulderX = lerp(6, 6 + fold * 26, load);
          shoulderY = lerp(-97, -86 + fold * 21, load);
          headOffsetX = lerp(2, 15, fold);
          headOffsetY = lerp(-20, -11, fold);
          frontFootTarget = { x: 19, y: 0 };
          backFootTarget = { x: -21, y: 0 };
          // One hand hauls the arm down across the chest, the other holds the waist
          frontHandTarget = { x: lerp(-24, 60, fold), y: lerp(-106, -26, fold) };
          backHandTarget = { x: lerp(-36, 46, fold), y: lerp(-72, -34, fold) };
        } else if (move === 'pull_trip') {
          // Yanks them forward by the sleeve, over a leg stuck out in front of their shins
          const pull = clamp((windup - 0.16) / 0.5, 0, 1) * settle;
          const stick = clamp(windup / 0.3, 0, 1) * settle;
          hipX = lerp(4, -12, pull);
          hipY = -60 + stick * 6;
          shoulderX = lerp(14, -26, pull);
          shoulderY = lerp(-97, -88, pull);
          headOffsetX = lerp(3, -5, pull);
          frontFootTarget = { x: lerp(20, 44, stick), y: -stick * 8 };
          backFootTarget = { x: lerp(-20, -30, stick), y: 0 };
          frontHandTarget = { x: lerp(52, -70, pull), y: lerp(-92, -58, pull) - Math.sin(pull * Math.PI) * 14 };
          backHandTarget = { x: lerp(46, -78, pull), y: lerp(-84, -48, pull) - Math.sin(pull * Math.PI) * 14 };
        } else if (move === 'leg_throw') {
          // Drops back onto the hands, hooks both legs around the neck, and drags them down and over
          const drop = clamp(windup / 0.36, 0, 1);
          const drag = clamp((windup - 0.4) / 0.6, 0, 1);
          const rise = clamp((recovery - GET_UP_AT) / (1 - GET_UP_AT), 0, 1);
          const down = 1 - rise;
          hipX = lerp(4, lerp(12, -4, drag), drop) * down;
          hipY = lerp(-60, lerp(lerp(-60, -58, drop), -13, drag), down);
          shoulderX = lerp(6, lerp(lerp(12, -20, drop), -38, drag), down);
          shoulderY = lerp(-97, lerp(lerp(-97, -36, drop), -18, drag), down);
          headOffsetX = lerp(2, lerp(3, -14, drop), down);
          headOffsetY = lerp(-20, lerp(lerp(-20, 6, drop), -9, drag), down);
          const whip = Math.sin(drag * Math.PI * 0.5);
          frontFootTarget = {
            x: lerp(17, lerp(lerp(20, 62, drop), 58, drag) + Math.sin(drag * Math.PI) * 12, down),
            y: lerp(0, lerp(-drop * 112, -5, whip), down),
          };
          backFootTarget = {
            x: lerp(-16, lerp(lerp(-20, 54, drop), 48, drag) + Math.sin(drag * Math.PI) * 12, down),
            y: lerp(0, lerp(-drop * 98, -3, whip), down),
          };
          frontHandTarget = { x: lerp(28, lerp(lerp(46, -6, drop), -24, drag), down), y: lerp(-100, lerp(lerp(-90, 0, drop), -2, drag), down) };
          backHandTarget = { x: lerp(12, lerp(lerp(40, -44, drop), -62, drag), down), y: lerp(-106, lerp(lerp(-84, 0, drop), -2, drag), down) };
        } else if (move === 'wrist_throw') {
          // Sinks into a deep stance and winds the caught wrist up, around, and down to the floor
          const sink = clamp(windup / 0.4, 0, 1) * settle;
          const lift = Math.sin(clamp(windup / 0.5, 0, 1) * Math.PI) * 26;
          const crank = clamp((windup - 0.34) / 0.6, 0, 1) * settle;
          hipX = 4 + sink * 4;
          hipY = -60 + sink * 17 + crank * 3;
          shoulderX = lerp(12, 22, crank);
          shoulderY = lerp(-97, -82, sink) + crank * 9;
          headOffsetX = lerp(3, 8, crank);
          headOffsetY = lerp(-20, -17, crank);
          frontFootTarget = { x: lerp(20, 34, sink), y: 0 };
          backFootTarget = { x: lerp(-20, -32, sink), y: 0 };
          frontHandTarget = { x: lerp(52, 60, crank), y: lerp(-88, -30, crank) - lift };
          backHandTarget = { x: lerp(46, 52, crank), y: lerp(-80, -24, crank) - lift };
        } else if (move === 'roll_throw') {
          // Sit back under the opponent, kick them overhead, then roll over and up
          const drop = clamp(windup / 0.3, 0, 1);
          const kick = clamp((windup - 0.12) / 0.2, 0, 1) * (1 - clamp((windup - 0.7) / 0.3, 0, 1));
          const rise = clamp((recovery - 0.45) / 0.55, 0, 1);
          const tuck = drop * (1 - rise);
          hipX = lerp(4, -2, tuck);
          hipY = lerp(-60, -23, tuck);
          shoulderX = lerp(8, 4, tuck);
          shoulderY = lerp(-97, -47, tuck);
          headOffsetX = lerp(3, 6, tuck);
          headOffsetY = lerp(-20, -11, tuck);
          frontFootTarget = { x: lerp(20, 15, tuck) + kick * 50, y: -10 * tuck - kick * 18 };
          backFootTarget = { x: lerp(-20, 7, tuck) + kick * 54, y: -8 * tuck - kick * 8 };
          frontHandTarget = { x: lerp(38, 18, tuck) + kick * 22, y: lerp(-106, -34, tuck) - kick * 26 };
          backHandTarget = { x: lerp(34, 11, tuck) + kick * 22, y: lerp(-92, -38, tuck) - kick * 28 };
          // On their back with legs up while the opponent passes over, then the rest of the roll
          const turn =
            0.27 * clamp(windup / 0.35, 0, 1) +
            0.23 * clamp((windup - 0.65) / 0.35, 0, 1) +
            0.5 * clamp(recovery / 0.7, 0, 1);
          spinAngleRad = -turn * Math.PI * 2;
          spinPivot = { x: 3, y: -36 };
          clampAboveFloor = true;
        } else if (move === 'catch_throw') {
          // Clamp the foot, dip, then heave it up and away
          const hold = clamp(windup / KICK_CATCH.holdShare, 0, 1);
          const heave = clamp((windup - KICK_CATCH.holdShare) / 0.2, 0, 1) * settle;
          const dip = Math.sin(hold * Math.PI) * 7;
          hipX = 2 + heave * 12;
          hipY = -60 + dip;
          shoulderX = 6 - dip * 0.8 + heave * 16;
          shoulderY = -97 + dip;
          frontFootTarget = { x: 20 + heave * 12, y: 0 };
          frontHandTarget = { x: lerp(36, 72, heave), y: lerp(-90, -126, heave) };
          backHandTarget = { x: lerp(30, 66, heave), y: lerp(-80, -112, heave) };
        } else if (move === 'arm_drag') {
          // Take the wrist in both hands, step back and haul it down past the knee
          const hold = clamp(windup / ARM_DRAG.holdShare, 0, 1) * settle;
          const pull = clamp((windup - ARM_DRAG.holdShare) / 0.35, 0, 1) * settle;
          hipX = -hold * 8 - pull * 4;
          hipY = -60 + hold * 4 + pull * 10;
          shoulderX = lerp(8, -6, hold) + pull * 16;
          shoulderY = -97 + hold * 3 + pull * 16;
          headOffsetY = lerp(-20, -17, pull);
          frontFootTarget = { x: 22, y: 0 };
          backFootTarget = { x: lerp(-18, -32, hold), y: 0 };
          frontHandTarget = { x: lerp(38, 46, pull), y: lerp(-96, -40, pull) };
          backHandTarget = { x: lerp(30, 36, pull), y: lerp(-92, -34, pull) };
        } else if (move === 'ground_pound') {
          const mount = clamp(elapsedMs / GROUND_APPROACH_MS.ground_pound, 0, 1) * settle;
          const hop = Math.sin(mount * Math.PI) * 22;
          const punch = this.computeRepeatedHit('ground_pound', elapsedMs);
          const isFrontHand = punch.index % 2 === 0;
          hipX = lerp(4, -8, mount);
          hipY = lerp(-60, -36, mount) - hop;
          shoulderX = lerp(12, 10 + punch.reach * 8, mount);
          shoulderY = lerp(-97, -72 + punch.reach * 6, mount) - hop;
          headOffsetX = lerp(3, 7, mount);
          headOffsetY = -18;
          // Kneeling astride, one leg on each side
          frontFootTarget = { x: lerp(20, 13, mount), y: -hop * 1.4 };
          backFootTarget = { x: lerp(-20, -34, mount), y: -hop * 1.4 };
          const strikeHand = {
            x: lerp(4, 39, punch.reach),
            y: lerp(-112, -30, punch.reach),
          };
          const guardHand = { x: 24, y: -84 };
          const front = isFrontHand ? strikeHand : guardHand;
          const back = isFrontHand ? guardHand : strikeHand;
          frontHandTarget = { x: lerp(26, front.x, mount), y: lerp(-100, front.y, mount) - hop };
          backHandTarget = { x: lerp(14, back.x, mount), y: lerp(-104, back.y, mount) - hop };
        } else if (move === 'head_smash') {
          // Kneels astride, takes the head in both hands, hauls it up and slams it down
          const kneel = clamp(elapsedMs / GROUND_APPROACH_MS.head_smash, 0, 1) * settle;
          const hop = Math.sin(kneel * Math.PI) * 22;
          const lift = this.computeHeadLift(elapsedMs);
          hipX = lerp(4, -10, kneel);
          hipY = lerp(-60, -36 - lift * 4, kneel) - hop;
          shoulderX = lerp(12, 17 - lift * 15, kneel);
          shoulderY = lerp(-97, -65 - lift * 12, kneel) - hop;
          headOffsetX = lerp(3, 8, kneel);
          headOffsetY = -18;
          frontFootTarget = { x: lerp(20, 13, kneel), y: -hop * 1.4 };
          backFootTarget = { x: lerp(-20, -34, kneel), y: -hop * 1.4 };
          const held = fallenHead(lift);
          const headX = -GROUND_SEAT_PX.head_smash - held.x;
          frontHandTarget = { x: lerp(26, headX - 7, kneel), y: lerp(-100, held.y - 9, kneel) - hop };
          backHandTarget = { x: lerp(14, headX + 7, kneel), y: lerp(-104, held.y - 10, kneel) - hop };
        } else if (move === 'ground_stomp') {
          // Walks up, lifts the knee high, and drives the heel down with all their weight
          const { strikeAtMs } = GRAPPLE_MOVES.ground_stomp;
          const approachMs = GROUND_APPROACH_MS.ground_stomp;
          const walk = clamp(elapsedMs / approachMs, 0, 1);
          const drive = clamp(1 - (strikeAtMs - elapsedMs) / 80, 0, 1);
          const raise = clamp((elapsedMs - approachMs) / 150, 0, 1);
          const stride = walk < 1 ? Math.cos(walk * Math.PI * 2) : 1;
          const step = Math.sin(walk * Math.PI * 2);
          const lean = raise * (1 - drive);
          hipX = lerp(4, 4 + drive * 9 - lean * 5, settle);
          hipY = lerp(-60, -61 - lean * 2 + drive * 5, settle);
          shoulderX = lerp(12, 12 - lean * 14 + drive * 12, settle);
          shoulderY = lerp(-97, -98 + drive * 8, settle);
          headOffsetX = lerp(3, 5 + drive * 3, settle);
          frontFootTarget = {
            x: lerp(20, lerp(20 * stride, 30 + drive * 4, raise), settle),
            y: lerp(0, lerp(-Math.max(0, -step) * 14, lerp(-50, -26, drive), raise), settle),
          };
          backFootTarget = { x: lerp(-20 * stride, -12, raise), y: -Math.max(0, step) * 14 };
          frontHandTarget = {
            x: lerp(30, lerp(26 - stride * 8, -24 + drive * 8, raise), settle),
            y: lerp(-100, lerp(-76, -112 + drive * 40, raise), settle),
          };
          backHandTarget = {
            x: lerp(14, lerp(stride * 12, 36 - drive * 14, raise), settle),
            y: lerp(-104, lerp(-72, -116 + drive * 34, raise), settle),
          };
        }
        break;
      }

      case 'grabbed': {
        const { move, windup, recovery } = this.fighter.grapplePose;
        const struggle = Math.sin(this.fighter.currentTimeMs * 0.03) * 2.5;
        hipX = -4;
        hipY = -58;
        shoulderX = 4;
        shoulderY = -94;
        headOffsetX = 3;
        headOffsetY = -18;
        frontHandTarget = { x: 17, y: -72 + struggle };
        backHandTarget = { x: -8, y: -66 - struggle };
        if (move === 'shove') {
          const push = clamp((windup - 0.35) / 0.65, 0, 1);
          shoulderX = lerp(4, -12, push);
          headOffsetX = lerp(3, 7, push);
        } else if (this.isInHold) {
          // Head dragged down to chest height by a neck hold, and folded further by each knee
          const hit = move === null ? 0 : windup * windup * (1 - recovery);
          const isNeckHold = this.fighter.heldBy === 'muay_thai';
          const isBodyHit = move === 'clinch_knee' || move === 'gut_punch';
          hipX = -9 - (isBodyHit ? hit * 8 : 0);
          shoulderX = isNeckHold ? 13 : 5;
          shoulderY = isNeckHold ? -88 : -95;
          headOffsetX = isNeckHold ? 13 : 5;
          headOffsetY = isNeckHold ? -11 : -18;
          if (isBodyHit) {
            shoulderX += hit * (isNeckHold ? 0 : 10);
            shoulderY += hit * 6;
          } else if (move === 'clinch_elbow') {
            headOffsetX -= hit * 12;
            headOffsetY -= hit * 5;
          } else if (move === 'headbutt' || move === 'palm_strike') {
            shoulderX -= hit * 10;
            headOffsetX -= hit * 15;
          } else if (move === 'elbow_spike' || move === 'face_knee') {
            // Bent double
            shoulderX += hit * 9;
            shoulderY += hit * 14;
            headOffsetY += hit * 8;
          }
          backFootTarget = { x: -24, y: 0 };
          frontHandTarget = { x: 27, y: -66 + struggle * 2 };
          backHandTarget = { x: 18, y: -58 - struggle * 2 };
        } else if (move === 'spin_pull') {
          const pull = clamp((windup - 0.2) / 0.8, 0, 1);
          shoulderX = lerp(4, 24, pull);
          shoulderY = lerp(-94, -90, pull);
          headOffsetX = lerp(4, 10, pull);
          backHandTarget = { x: lerp(-8, -30, pull), y: lerp(-66, -100, pull) };
        } else if (move === 'trip') {
          const fall = clamp((windup - 0.45) / 0.55, 0, 1);
          shoulderX = lerp(4, -10, fall);
          frontFootTarget = { x: lerp(17, 38, fall), y: -fall * 12 };
          backFootTarget = { x: lerp(-16, 20, fall), y: -fall * 8 };
          frontHandTarget = { x: lerp(20, 34, fall), y: -108 + struggle * 3 };
          backHandTarget = { x: lerp(-8, -36, fall), y: -104 - struggle * 3 };
          spinAngleRad = -fall * Math.PI * 0.42;
        } else if (move === 'clinch_dump') {
          const flight = clamp((windup - 0.35) / 0.65, 0, 1);
          shoulderX = lerp(12, 2, flight);
          headOffsetX = lerp(8, -2, flight);
          headOffsetY = -16;
          frontFootTarget = { x: lerp(17, 26, flight), y: -flight * 8 };
          backFootTarget = { x: lerp(-16, 8, flight), y: -flight * 14 };
          frontHandTarget = { x: 30, y: -112 + struggle * 2 };
          backHandTarget = { x: -26, y: -116 - struggle * 2 };
          spinAngleRad = -flight * Math.PI * 0.5;
        } else if (move === 'knee') {
          // Pulled down onto the knee
          shoulderX = lerp(7, 17, windup);
          shoulderY = lerp(-94, -86, windup);
          headOffsetX = lerp(5, 13, windup);
          headOffsetY = lerp(-18, -12, windup);
        } else if (move === 'suplex') {
          // Carried over upside down, legs trailing, to land flat on the back
          const { flight } = throwFlight(move, windup);
          const kick = Math.sin(flight * Math.PI);
          shoulderX = lerp(4, 2, flight);
          frontFootTarget = { x: 15 + kick * 14, y: -4 - kick * 6 };
          backFootTarget = { x: -14 - kick * 8, y: -2 };
          frontHandTarget = { x: 26, y: -78 + struggle * 2 - flight * 30 };
          backHandTarget = { x: -22, y: -84 - struggle * 2 - flight * 24 };
          spinAngleRad = flight * Math.PI * 1.5;
        } else if (move === 'hip_throw') {
          // Bent over the attacker's back, then rolled off the far side
          const { flight } = throwFlight(move, windup);
          const fold = Math.sin(clamp(windup / 0.8, 0, 1) * Math.PI);
          hipX = -4 - fold * 6;
          shoulderX = 4 + fold * 18;
          shoulderY = -94 + fold * 12;
          headOffsetX = 3 + fold * 7;
          frontFootTarget = { x: lerp(17, 12, flight), y: -4 * flight };
          backFootTarget = { x: lerp(-16, -14, flight), y: -2 * flight };
          frontHandTarget = { x: 50, y: -84 + struggle };
          backHandTarget = { x: lerp(8, -20, flight), y: -104 - struggle * 2 };
          spinAngleRad = flight * Math.PI * 1.5;
        } else if (move === 'pull_trip') {
          // Stumbles forward, catches a shin, and goes down flat on the face
          const lurch = clamp(windup / 0.42, 0, 1);
          const { flight } = throwFlight(move, windup);
          hipX = -2;
          shoulderX = lerp(4, lerp(24, 4, flight), lurch);
          shoulderY = lerp(-94, lerp(-88, -98, flight), lurch);
          headOffsetX = lerp(3, 9, lurch);
          headOffsetY = -17;
          frontHandTarget = { x: lerp(24, 48, lurch), y: lerp(-80, -112, lurch) + struggle * 2 };
          backHandTarget = { x: lerp(-8, 30, flight), y: lerp(-70, -128, flight) - struggle * 2 };
          frontFootTarget = { x: lerp(17, -6, lurch), y: 0 };
          backFootTarget = { x: lerp(-16, -26, lurch), y: -lurch * 10 };
          spinAngleRad = flight * Math.PI * 0.5;
        } else if (move === 'leg_throw' || move === 'wrist_throw') {
          // Dragged down by the neck or the arm first, and the legs whip over after
          const { flight } = throwFlight(move, windup);
          const isByNeck = move === 'leg_throw';
          const bend = Math.sin(clamp(windup / 0.75, 0, 1) * Math.PI);
          hipX = -4 - bend * 6;
          shoulderX = 4 + bend * 20;
          shoulderY = -94 + bend * 12;
          headOffsetX = 3 + bend * 9;
          headOffsetY = -18 + bend * 5;
          frontHandTarget = isByNeck
            ? { x: shoulderX + 14, y: shoulderY + 4 + struggle * 2 }
            : { x: 50, y: -96 + bend * 16 };
          backHandTarget = { x: lerp(-8, -30, flight), y: -100 - struggle * 2 };
          frontFootTarget = { x: lerp(17, 22, flight), y: -8 * flight };
          backFootTarget = { x: lerp(-16, -8, flight), y: -2 * flight };
          spinAngleRad = flight * Math.PI * 1.5;
        } else if (move === 'roll_throw') {
          // Folded over the thrower's feet, then turned right over
          const fold = Math.sin(Math.min(1, windup / 0.6) * Math.PI) * 14;
          hipX = -4 - fold * 0.6;
          shoulderX = 4 + fold;
          shoulderY = -94 + fold * 0.6;
          frontFootTarget = { x: lerp(17, 10, windup), y: -4 };
          backFootTarget = { x: lerp(-16, -10, windup), y: -2 };
          frontHandTarget = { x: 32, y: -104 + struggle * 2 };
          backHandTarget = { x: 20, y: -112 - struggle * 2 };
          spinAngleRad = windup * Math.PI * 1.5;
        } else if (move === 'catch_throw') {
          // Hopping on one leg while the other is held, then tipped over backward
          const flight = clamp((windup - KICK_CATCH.holdShare) / (1 - KICK_CATCH.holdShare), 0, 1);
          hipX = 6;
          hipY = -61;
          shoulderX = -8;
          shoulderY = -95;
          headOffsetX = -3;
          frontFootTarget = { x: lerp(54, 44, flight), y: lerp(-88, -78, flight) };
          backFootTarget = { x: lerp(2, 14, flight), y: lerp(struggle, -8, flight) };
          frontHandTarget = { x: lerp(20, 34, flight), y: -120 + struggle * 3 };
          backHandTarget = { x: -44, y: -108 - struggle * 3 };
          spinAngleRad = -flight * Math.PI * 0.5;
        } else if (move === 'arm_drag') {
          // Dragged forward by the arm until the feet leave the ground, then over onto the back
          const stretch = clamp(windup / ARM_DRAG.holdShare, 0, 1);
          const flight = clamp((windup - ARM_DRAG.holdShare) / (1 - ARM_DRAG.holdShare), 0, 1);
          shoulderX = lerp(6, 24, stretch) * (1 - flight * 0.8);
          shoulderY = lerp(-95, -84, stretch) - flight * 10;
          headOffsetX = lerp(4, 11, stretch) * (1 - flight);
          headOffsetY = -16;
          frontFootTarget = { x: lerp(17, 12, stretch), y: -flight * 12 };
          backFootTarget = { x: lerp(-16, -34, stretch) + flight * 30, y: -stretch * 6 - flight * 6 };
          frontHandTarget = { x: lerp(50, 60, stretch), y: lerp(-98, -90, stretch) };
          backHandTarget = { x: -26, y: -104 - struggle * 2 };
          spinAngleRad = flight * Math.PI * 1.5;
        } else if (isGroundMove(move)) {
          const jolt = this.fighter.hitFlashMs > 0 ? 3 : 0;
          hipX = -4;
          hipY = -14;
          shoulderX = -34;
          shoulderY = -19 + jolt;
          headOffsetX = -15;
          headOffsetY = -6 + jolt;
          frontFootTarget = { x: 30, y: -3 - jolt * 3 };
          backFootTarget = { x: 18, y: -2 };
          frontHandTarget = { x: -22, y: -40 + struggle * 2 };
          backHandTarget = { x: -50, y: -44 - struggle * 2 };
          if (move === 'head_smash') {
            // The head comes up off the ground in the attacker's hands, and the shoulders follow
            const lift = this.computeHeadLift(this.fighter.grapplePose.elapsedMs);
            const held = fallenHead(lift);
            shoulderX = lerp(-34, -27, lift);
            shoulderY = lerp(-19, -38, lift) + jolt;
            headOffsetX = held.x - shoulderX;
            headOffsetY = held.y + jolt - shoulderY;
            frontHandTarget = { x: lerp(-22, -14, lift), y: -46 - lift * 12 + struggle * 2 };
            backHandTarget = { x: lerp(-50, -44, lift), y: -8 };
          } else if (move === 'ground_stomp') {
            // Folds up around the foot
            const crush = this.fighter.hitFlashMs > 0 ? 1 : 0;
            frontFootTarget = { x: 30 - crush * 6, y: -3 - crush * 22 };
            frontHandTarget = { x: -14, y: -42 + struggle * 2 };
            backHandTarget = { x: -30, y: -46 - struggle * 2 };
          }
        }
        break;
      }

      case 'knockdown': {
        const gettingUp = this.fighter.isGrounded && this.fighter.stateTimerMs < GET_UP_MS;
        if (gettingUp) {
          const rise = 1 - this.fighter.stateTimerMs / GET_UP_MS;
          hipX = -4;
          hipY = lerp(-14, -52, rise);
          shoulderX = lerp(-16, 4, rise);
          shoulderY = lerp(-24, -86, rise);
          headOffsetX = 2;
          headOffsetY = -17;
          frontFootTarget = { x: 18, y: 0 };
          backFootTarget = { x: -12, y: 0 };
          frontHandTarget = { x: 15, y: lerp(-4, -84, rise) };
          backHandTarget = { x: -8, y: lerp(-12, -88, rise) };
        } else {
          hipX = -4;
          hipY = -16;
          shoulderX = -34;
          shoulderY = -23;
          headOffsetX = -15;
          headOffsetY = -6;
          frontFootTarget = { x: 28, y: this.fighter.isGrounded ? -3 : -14 };
          backFootTarget = { x: 16, y: this.fighter.isGrounded ? -2 : -22 };
          frontHandTarget = { x: -14, y: -4 };
          backHandTarget = { x: -42, y: -6 };
        }
        break;
      }

      case 'ko': {
        if (!this.fighter.isGrounded) {
          hipX = -2;
          hipY = -42;
          shoulderX = -28;
          shoulderY = -56;
          headOffsetX = -15;
          headOffsetY = -10;
          frontFootTarget = { x: 26, y: -16 };
          backFootTarget = { x: 12, y: -24 };
          frontHandTarget = { x: -10, y: -76 };
          backHandTarget = { x: -40, y: -70 };
        } else {
          hipX = 2;
          hipY = -8;
          shoulderX = -34;
          shoulderY = -10;
          headOffsetX = -17;
          headOffsetY = -4;
          frontFootTarget = { x: 42, y: -3 };
          backFootTarget = { x: 28, y: -2 };
          frontHandTarget = { x: -18, y: -2 };
          backHandTarget = { x: -48, y: -3 };
          frontKneeBend = 1;
        }
        break;
      }

      case 'victory': {
        const pump = Math.sin(t * 9.5) * 7;
        hipX = 0;
        hipY = -62;
        shoulderX = 2;
        shoulderY = -100;
        headOffsetX = 2;
        headOffsetY = -20;
        frontFootTarget = { x: 18, y: 0 };
        backFootTarget = { x: -18, y: 0 };
        frontHandTarget = { x: 18, y: -146 + pump };
        backHandTarget = { x: -16, y: -142 - pump };
        frontElbowBend = 1;
        backElbowBend = -1;
        break;
      }

      case 'attack':
      case 'special': {
        const attackPose = this.addFollowThrough(this.computeAttackLocalPose());
        hipX = attackPose.hipX;
        hipY = attackPose.hipY;
        shoulderX = attackPose.shoulderX;
        shoulderY = attackPose.shoulderY;
        headOffsetX = attackPose.headOffsetX;
        headOffsetY = attackPose.headOffsetY;
        frontHandTarget = attackPose.frontHandTarget;
        backHandTarget = attackPose.backHandTarget;
        frontFootTarget = attackPose.frontFootTarget;
        backFootTarget = attackPose.backFootTarget;
        frontElbowBend = attackPose.frontElbowBend;
        backElbowBend = attackPose.backElbowBend;
        frontKneeBend = attackPose.frontKneeBend;
        backKneeBend = attackPose.backKneeBend;
        break;
      }
    }

    let hip: Vec2 = { x: hipX, y: hipY };
    let shoulder: Vec2 = { x: shoulderX, y: shoulderY };
    let neck: Vec2 = {
      x: shoulderX + headOffsetX * 0.36,
      y: shoulderY + headOffsetY * 0.36,
    };
    let head: Vec2 = {
      x: shoulderX + headOffsetX,
      y: shoulderY + headOffsetY,
    };

    const frontArm = solveTwoBoneIK(
      shoulder,
      frontHandTarget,
      UPPER_ARM_LEN,
      FOREARM_LEN,
      frontElbowBend,
    );
    const backArm = solveTwoBoneIK(
      shoulder,
      backHandTarget,
      UPPER_ARM_LEN,
      FOREARM_LEN,
      backElbowBend,
    );
    const frontLeg = solveTwoBoneIK(
      hip,
      frontFootTarget,
      THIGH_LEN,
      SHIN_LEN,
      frontKneeBend,
    );
    const backLeg = solveTwoBoneIK(
      hip,
      backFootTarget,
      THIGH_LEN,
      SHIN_LEN,
      backKneeBend,
    );

    let frontElbow = frontArm.joint;
    let frontHand = frontArm.end;
    let backElbow = backArm.joint;
    let backHand = backArm.end;
    let frontKnee = frontLeg.joint;
    let frontFoot = frontLeg.end;
    let backKnee = backLeg.joint;
    let backFoot = backLeg.end;

    if (spinAngleRad !== 0) {
      head = rotatePoint(head, spinPivot, spinAngleRad);
      neck = rotatePoint(neck, spinPivot, spinAngleRad);
      shoulder = rotatePoint(shoulder, spinPivot, spinAngleRad);
      hip = rotatePoint(hip, spinPivot, spinAngleRad);
      frontElbow = rotatePoint(frontElbow, spinPivot, spinAngleRad);
      frontHand = rotatePoint(frontHand, spinPivot, spinAngleRad);
      backElbow = rotatePoint(backElbow, spinPivot, spinAngleRad);
      backHand = rotatePoint(backHand, spinPivot, spinAngleRad);
      frontKnee = rotatePoint(frontKnee, spinPivot, spinAngleRad);
      frontFoot = rotatePoint(frontFoot, spinPivot, spinAngleRad);
      backKnee = rotatePoint(backKnee, spinPivot, spinAngleRad);
      backFoot = rotatePoint(backFoot, spinPivot, spinAngleRad);

      if (clampAboveFloor) {
        const lowestY = Math.max(
          head.y + HEAD_RADIUS,
          shoulder.y + 2,
          hip.y + 2,
          frontElbow.y,
          frontHand.y,
          backElbow.y,
          backHand.y,
          frontKnee.y,
          frontFoot.y,
          backKnee.y,
          backFoot.y,
        );
        if (lowestY > -1) {
          const liftY = -1 - lowestY;
          head = { x: head.x, y: head.y + liftY };
          neck = { x: neck.x, y: neck.y + liftY };
          shoulder = { x: shoulder.x, y: shoulder.y + liftY };
          hip = { x: hip.x, y: hip.y + liftY };
          frontElbow = { x: frontElbow.x, y: frontElbow.y + liftY };
          frontHand = { x: frontHand.x, y: frontHand.y + liftY };
          backElbow = { x: backElbow.x, y: backElbow.y + liftY };
          backHand = { x: backHand.x, y: backHand.y + liftY };
          frontKnee = { x: frontKnee.x, y: frontKnee.y + liftY };
          frontFoot = { x: frontFoot.x, y: frontFoot.y + liftY };
          backKnee = { x: backKnee.x, y: backKnee.y + liftY };
          backFoot = { x: backFoot.x, y: backFoot.y + liftY };
        }
      }
    }

    const toWorld = (pt: Vec2): Vec2 => ({
      x: this.x + pt.x * this.fighter.facing,
      y: this.y + pt.y,
    });

    return {
      head: toWorld(head),
      neck: toWorld(neck),
      shoulder: toWorld(shoulder),
      hip: toWorld(hip),
      frontElbow: toWorld(frontElbow),
      frontHand: toWorld(frontHand),
      backElbow: toWorld(backElbow),
      backHand: toWorld(backHand),
      frontKnee: toWorld(frontKnee),
      frontFoot: toWorld(frontFoot),
      backKnee: toWorld(backKnee),
      backFoot: toWorld(backFoot),
    };
  }

  /** How far up the head is during a head smash: 0 on the ground, 1 all the way up. */
  private computeHeadLift(elapsedMs: number): number {
    const { earlyStrikesAtMs = [], strikeAtMs } = GRAPPLE_MOVES.head_smash;
    const hits = [...earlyStrikesAtMs, strikeAtMs];
    const next = hits.findIndex((hitMs) => elapsedMs < hitMs);
    if (next < 0) {
      return 0;
    }
    const riseFromMs = next === 0 ? GROUND_APPROACH_MS.head_smash : hits[next - 1] + 40;
    const rise = clamp((elapsedMs - riseFromMs) / 120, 0, 1);
    return Math.min(rise * (2 - rise), clamp((hits[next] - elapsedMs) / 70, 0, 1));
  }

  /** Which hit of a repeated grapple move is coming, and how far it has gone in, from 0 to 1. */
  private computeRepeatedHit(
    move: 'ground_pound',
    elapsedMs: number,
  ): { index: number; reach: number } {
    const { earlyStrikesAtMs = [], strikeAtMs } = GRAPPLE_MOVES[move];
    const hits = [...earlyStrikesAtMs, strikeAtMs];
    const swingMs = 70;
    const pullBackMs = 70;
    // Each limb stays in briefly after its hit, then the other one takes over
    const next = hits.findIndex((hitMs) => elapsedMs < hitMs + pullBackMs);
    if (next < 0) {
      return { index: hits.length, reach: 0 };
    }
    const untilHitMs = hits[next] - elapsedMs;
    const reach =
      untilHitMs >= 0
        ? clamp(1 - untilHitMs / swingMs, 0, 1)
        : clamp(1 + untilHitMs / pullBackMs, 0, 1);
    return { index: next, reach };
  }

  /**
   * The body turned head over heels around its middle: 0 is upright, half a turn is a handstand,
   * and positive turns go forward. `spread` is how far the legs and arms open, in radians.
   */
  private computeTumblePose(turn: number, spread: number): ReturnType<StickFighter['computeAttackLocalPose']> {
    const up = (length: number, open = 0): Vec2 => ({
      x: Math.sin(turn + open) * length,
      y: -Math.cos(turn + open) * length,
    });
    const middle = -78;
    const hip = up(-19);
    const shoulder = up(19);
    const head = up(20);
    // Limbs reach away from the body, but never through the floor
    const reach = (from: Vec2, limb: Vec2): Vec2 => ({
      x: from.x + limb.x,
      y: Math.min(0, middle + from.y + limb.y),
    });
    return {
      hipX: hip.x,
      hipY: middle + hip.y,
      shoulderX: shoulder.x,
      shoulderY: middle + shoulder.y,
      headOffsetX: head.x,
      headOffsetY: head.y,
      frontHandTarget: reach(shoulder, up(56, spread * 0.6)),
      backHandTarget: reach(shoulder, up(56, -spread * 0.6)),
      frontFootTarget: reach(hip, up(-63, -spread)),
      backFootTarget: reach(hip, up(-63, spread)),
      frontElbowBend: 1,
      backElbowBend: 1,
      frontKneeBend: -1,
      backKneeBend: -1,
    };
  }

  /** Lets the hands of a flowing strike carry on round after the hit, instead of stopping dead. */
  private addFollowThrough(pose: ReturnType<StickFighter['computeAttackLocalPose']>): typeof pose {
    const attack = this.fighter.currentAttack;
    const path = attack && FOLLOW_THROUGH[attack.kind];
    if (!path) {
      return pose;
    }
    const { startupMs, activeMs, recoveryMs } = ATTACK_SPECS[attack.kind];
    const share = clamp((attack.elapsedMs - startupMs - 25) / (activeMs + 30), 0, 1);
    const fade = 1 - clamp((attack.elapsedMs - startupMs - activeMs) / recoveryMs, 0, 1);
    const drift = share * share * (3 - 2 * share) * fade;
    const move = (hand: Vec2, by: Vec2): Vec2 => ({ x: hand.x + by.x * drift, y: hand.y + by.y * drift });
    return {
      ...pose,
      hipX: pose.hipX + path.lean * 0.5 * drift,
      hipY: pose.hipY + 4 * drift,
      shoulderX: pose.shoulderX + path.lean * drift,
      shoulderY: pose.shoulderY + 5 * drift,
      frontHandTarget: move(pose.frontHandTarget, path.front),
      backHandTarget: move(pose.backHandTarget, path.back),
    };
  }

  private computeAttackLocalPose(): {
    hipX: number;
    hipY: number;
    shoulderX: number;
    shoulderY: number;
    headOffsetX: number;
    headOffsetY: number;
    frontHandTarget: Vec2;
    backHandTarget: Vec2;
    frontFootTarget: Vec2;
    backFootTarget: Vec2;
    frontElbowBend: 1 | -1;
    backElbowBend: 1 | -1;
    frontKneeBend: 1 | -1;
    backKneeBend: 1 | -1;
  } {
    const atk = this.fighter.currentAttack;
    const kind: AttackKind = atk ? atk.kind : 'jab';
    const spec = ATTACK_SPECS[kind];
    const recoveryMs = this.fighter.getEffectiveRecoveryMs(spec);
    const elapsed = atk ? atk.elapsedMs : 0;

    let ext = 0;
    let windup = 0;
    if (elapsed < spec.startupMs) {
      windup = clamp(elapsed / Math.max(1, spec.startupMs), 0, 1);
      ext = 0;
    } else if (elapsed < spec.startupMs + spec.activeMs) {
      windup = 0;
      const a = (elapsed - spec.startupMs) / Math.max(1, spec.activeMs);
      ext = Math.min(1, 0.85 + Math.sin(a * Math.PI) * 0.15);
    } else {
      const r = (elapsed - spec.startupMs - spec.activeMs) / Math.max(1, recoveryMs);
      ext = 1 - clamp(r, 0, 1);
    }

    switch (kind) {
      case 'jab': {
        return {
          hipX: lerp(0, 6, ext) - windup * 3,
          hipY: -61,
          shoulderX: lerp(4, 17, ext) - windup * 5,
          shoulderY: -99,
          headOffsetX: 3,
          headOffsetY: -20,
          frontHandTarget: {
            x: lerp(24 - windup * 10, 73, ext),
            y: lerp(-101, -102, ext),
          },
          backHandTarget: { x: 10, y: -107 },
          frontFootTarget: { x: lerp(17, 23, ext), y: 0 },
          backFootTarget: { x: -16, y: 0 },
          frontElbowBend: 1,
          backElbowBend: 1,
          frontKneeBend: -1,
          backKneeBend: -1,
        };
      }

      case 'cross': {
        return {
          hipX: lerp(0, 10, ext) - windup * 5,
          hipY: -60,
          shoulderX: lerp(4, 25, ext) - windup * 8,
          shoulderY: -97,
          headOffsetX: 5,
          headOffsetY: -20,
          frontHandTarget: { x: lerp(24, 9, ext), y: -101 },
          backHandTarget: {
            x: lerp(8 - windup * 16, 82, ext),
            y: lerp(-105, -100, ext),
          },
          frontFootTarget: { x: lerp(18, 27, ext), y: 0 },
          backFootTarget: { x: -15, y: 0 },
          frontElbowBend: 1,
          backElbowBend: 1,
          frontKneeBend: -1,
          backKneeBend: -1,
        };
      }

      case 'hook': {
        return {
          hipX: lerp(0, 9, ext) - windup * 4,
          hipY: -60,
          shoulderX: lerp(4, 22, ext) - windup * 8,
          shoulderY: -98,
          headOffsetX: 4,
          headOffsetY: -20,
          frontHandTarget: { x: lerp(24, 12, ext), y: -102 },
          backHandTarget: {
            x: windup > 0 ? lerp(8, -14, windup) : lerp(10, 68, ext),
            y: windup > 0 ? lerp(-105, -112, windup) : lerp(-112, -108, ext),
          },
          frontFootTarget: { x: lerp(18, 25, ext), y: 0 },
          backFootTarget: { x: -15, y: 0 },
          frontElbowBend: 1,
          backElbowBend: -1,
          frontKneeBend: -1,
          backKneeBend: -1,
        };
      }

      case 'elbow': {
        return {
          hipX: lerp(0, 9, ext) - windup * 3,
          hipY: -60,
          shoulderX: lerp(4, 24, ext) - windup * 5,
          shoulderY: -98,
          headOffsetX: 5,
          headOffsetY: -19,
          frontHandTarget: {
            x: windup > 0 ? lerp(24, 6, windup) : lerp(16, 26, ext),
            y: lerp(-100, -87, ext),
          },
          backHandTarget: { x: 10, y: -105 },
          frontFootTarget: { x: lerp(18, 25, ext), y: 0 },
          backFootTarget: { x: -15, y: 0 },
          frontElbowBend: -1,
          backElbowBend: 1,
          frontKneeBend: -1,
          backKneeBend: -1,
        };
      }

      case 'uppercut': {
        const crouchCoil = windup * 15;
        return {
          hipX: lerp(-2, 10, ext),
          hipY: -61 + crouchCoil - ext * 4,
          shoulderX: lerp(4, 17, ext) - windup * 6,
          shoulderY: -99 + crouchCoil - ext * 6,
          headOffsetX: 3,
          headOffsetY: -20,
          frontHandTarget: {
            x: lerp(20, 54, ext),
            y: lerp(-76 + crouchCoil, -148, ext),
          },
          backHandTarget: { x: 10, y: -104 + crouchCoil * 0.6 },
          frontFootTarget: { x: 22, y: 0 },
          backFootTarget: { x: -16, y: 0 },
          frontElbowBend: 1,
          backElbowBend: 1,
          frontKneeBend: -1,
          backKneeBend: -1,
        };
      }

      case 'body_shot': {
        const dip = Math.max(windup * 0.85, ext);
        return {
          hipX: lerp(-2, 11, ext) - windup * 4,
          hipY: lerp(-60, -45, dip),
          shoulderX: lerp(5, 23, ext) - windup * 6,
          shoulderY: lerp(-98, -76, dip),
          headOffsetX: 5,
          headOffsetY: -18,
          frontHandTarget: { x: 18, y: lerp(-102, -88, dip) },
          backHandTarget: {
            x: lerp(6 - windup * 14, 68, ext),
            y: lerp(-88, -78, ext),
          },
          frontFootTarget: { x: lerp(19, 26, ext), y: 0 },
          backFootTarget: { x: -17, y: 0 },
          frontElbowBend: 1,
          backElbowBend: 1,
          frontKneeBend: -1,
          backKneeBend: -1,
        };
      }

      case 'low_punch': {
        return {
          hipX: lerp(-2, 8, ext),
          hipY: -35,
          shoulderX: lerp(7, 20, ext) - windup * 4,
          shoulderY: -57,
          headOffsetX: 5,
          headOffsetY: -15,
          frontHandTarget: {
            x: lerp(22 - windup * 10, 66, ext),
            y: -55,
          },
          backHandTarget: { x: 11, y: -63 },
          frontFootTarget: { x: 23, y: 0 },
          backFootTarget: { x: -18, y: 0 },
          frontElbowBend: 1,
          backElbowBend: 1,
          frontKneeBend: -1,
          backKneeBend: -1,
        };
      }

      case 'air_punch': {
        return {
          hipX: lerp(0, -6, ext),
          hipY: -62,
          shoulderX: lerp(6, 22, ext),
          shoulderY: lerp(-100, -94, ext),
          headOffsetX: 5,
          headOffsetY: -19,
          frontHandTarget: {
            x: lerp(26 - windup * 10, 74, ext),
            y: lerp(-106, -78, ext),
          },
          backHandTarget: { x: lerp(-6, -16, ext), y: -104 },
          frontFootTarget: { x: lerp(16, -6, ext), y: -14 },
          backFootTarget: { x: lerp(-15, -26, ext), y: -22 },
          frontElbowBend: 1,
          backElbowBend: 1,
          frontKneeBend: -1,
          backKneeBend: -1,
        };
      }

      case 'front_kick': {
        const chamber = windup;
        return {
          hipX: lerp(0, 22, ext),
          hipY: -61,
          shoulderX: lerp(3, 4, ext),
          shoulderY: -99,
          headOffsetX: 0,
          headOffsetY: -20,
          frontHandTarget: { x: 26, y: -101 },
          backHandTarget: { x: -6, y: -105 },
          frontFootTarget: {
            x: chamber > 0 ? lerp(17, 22, chamber) : lerp(22, 84, ext),
            y: chamber > 0 ? lerp(0, -38, chamber) : lerp(-14, -82, ext),
          },
          backFootTarget: { x: lerp(-14, 2, ext), y: 0 },
          frontElbowBend: 1,
          backElbowBend: 1,
          frontKneeBend: -1,
          backKneeBend: -1,
        };
      }

      case 'high_kick': {
        const chamber = windup;
        return {
          hipX: lerp(0, 24, ext),
          hipY: -62,
          shoulderX: lerp(3, -3, ext),
          shoulderY: -97,
          headOffsetX: -2,
          headOffsetY: -19,
          frontHandTarget: { x: 24, y: -99 },
          backHandTarget: { x: -14, y: -101 },
          frontFootTarget: {
            x: chamber > 0 ? lerp(17, 24, chamber) : lerp(22, 78, ext),
            y: chamber > 0 ? lerp(0, -48, chamber) : lerp(-16, -112, ext),
          },
          backFootTarget: { x: lerp(-14, 5, ext), y: 0 },
          frontElbowBend: 1,
          backElbowBend: 1,
          frontKneeBend: -1,
          backKneeBend: -1,
        };
      }

      case 'higher_kick': {
        const chamber = windup;
        return {
          hipX: lerp(0, 24, ext),
          hipY: -63,
          shoulderX: lerp(3, -12, ext),
          shoulderY: -95,
          headOffsetX: -4,
          headOffsetY: -19,
          frontHandTarget: { x: 20, y: -98 },
          backHandTarget: { x: -20, y: -96 },
          frontFootTarget: {
            x: chamber > 0 ? lerp(17, 26, chamber) : lerp(24, 64, ext),
            y: chamber > 0 ? lerp(0, -60, chamber) : lerp(-28, -125, ext),
          },
          backFootTarget: { x: lerp(-14, 7, ext), y: 0 },
          frontElbowBend: 1,
          backElbowBend: 1,
          frontKneeBend: -1,
          backKneeBend: -1,
        };
      }

      case 'lower_kick': {
        const chamber = windup;
        return {
          hipX: lerp(0, 20, ext),
          hipY: -61,
          shoulderX: lerp(3, 1, ext),
          shoulderY: -98,
          headOffsetX: 1,
          headOffsetY: -20,
          frontHandTarget: { x: 26, y: -100 },
          backHandTarget: { x: -8, y: -104 },
          frontFootTarget: {
            x: chamber > 0 ? lerp(17, 20, chamber) : lerp(20, 82, ext),
            y: chamber > 0 ? lerp(0, -32, chamber) : lerp(-12, -68, ext),
          },
          backFootTarget: { x: lerp(-14, 2, ext), y: 0 },
          frontElbowBend: 1,
          backElbowBend: 1,
          frontKneeBend: -1,
          backKneeBend: -1,
        };
      }

      case 'leg_kick': {
        const chamber = windup;
        return {
          hipX: lerp(0, 18, ext),
          hipY: -60,
          shoulderX: lerp(4, 10, ext),
          shoulderY: -97,
          headOffsetX: 2,
          headOffsetY: -20,
          frontHandTarget: { x: 26, y: -100 },
          backHandTarget: { x: -8, y: -103 },
          frontFootTarget: {
            x: chamber > 0 ? lerp(17, 16, chamber) : lerp(18, 78, ext),
            y: chamber > 0 ? lerp(0, -30, chamber) : lerp(-26, -34, ext),
          },
          backFootTarget: { x: lerp(-14, 0, ext), y: 0 },
          frontElbowBend: 1,
          backElbowBend: 1,
          frontKneeBend: -1,
          backKneeBend: -1,
        };
      }

      case 'low_sweep': {
        return {
          hipX: lerp(-2, 22, ext),
          hipY: -26,
          shoulderX: lerp(4, -5, ext),
          shoulderY: -48,
          headOffsetX: 2,
          headOffsetY: -14,
          frontHandTarget: { x: 8, y: -6 },
          backHandTarget: { x: -16, y: -46 },
          frontFootTarget: {
            x: windup > 0 ? lerp(18, -8, windup) : lerp(18, 84, ext),
            y: -5,
          },
          backFootTarget: { x: lerp(-16, -2, ext), y: 0 },
          frontElbowBend: 1,
          backElbowBend: 1,
          frontKneeBend: -1,
          backKneeBend: -1,
        };
      }

      case 'stomp': {
        return {
          hipX: lerp(0, 13, ext),
          hipY: -60,
          shoulderX: lerp(4, 12, ext),
          shoulderY: -98,
          headOffsetX: 3,
          headOffsetY: -20,
          frontHandTarget: { x: 26, y: -100 },
          backHandTarget: { x: -4, y: -104 },
          frontFootTarget: {
            x: windup > 0 ? lerp(17, 25, windup) : lerp(25, 56, ext),
            y: windup > 0 ? lerp(0, -44, windup) : lerp(-42, -8, ext),
          },
          backFootTarget: { x: -12, y: 0 },
          frontElbowBend: 1,
          backElbowBend: 1,
          frontKneeBend: -1,
          backKneeBend: -1,
        };
      }

      case 'spinning_backhand':
      case 'spinning_elbow': {
        // Turns once around during the windup, so the arms swing across the body and back
        const isElbow = kind === 'spinning_elbow';
        const turn = this.spinTurn();
        const coil = windup > 0 ? 1 : 0;
        const strikeHand = isElbow
          ? { x: lerp(12, 27, ext), y: lerp(-100, -93, ext) }
          : { x: lerp(20, 88, ext), y: lerp(-98, -108, ext) };
        return {
          hipX: lerp(0, 10, ext),
          hipY: -60,
          shoulderX: lerp(4, isElbow ? 27 : 20, ext) * turn,
          shoulderY: isElbow ? -99 : -98,
          headOffsetX: lerp(2, isElbow ? 4 : -4, ext) * turn,
          headOffsetY: -20,
          frontHandTarget: coil ? { x: 40 * turn, y: -96 } : strikeHand,
          backHandTarget: coil ? { x: -30 * turn, y: -100 } : { x: lerp(8, -18, ext), y: -98 },
          frontFootTarget: { x: coil ? 18 * turn : lerp(17, 26, ext), y: 0 },
          backFootTarget: { x: coil ? -16 * turn : -17, y: coil ? -5 : 0 },
          frontElbowBend: isElbow && !coil ? -1 : 1,
          backElbowBend: 1,
          frontKneeBend: -1,
          backKneeBend: -1,
        };
      }

      case 'side_kick': {
        // Body tips right back while the heel drives out level
        const chamber = windup;
        return {
          hipX: lerp(0, 26, ext),
          hipY: lerp(-61, -66, ext),
          shoulderX: lerp(3, -9, Math.max(ext, chamber * 0.6)),
          shoulderY: lerp(-99, -84, ext),
          headOffsetX: lerp(0, -15, ext),
          headOffsetY: lerp(-20, -13, ext),
          frontHandTarget: { x: lerp(20, 14, ext), y: lerp(-104, -96, ext) },
          backHandTarget: { x: lerp(-4, -40, ext), y: lerp(-104, -64, ext) },
          frontFootTarget: {
            x: chamber > 0 ? lerp(17, 12, chamber) : lerp(17, 92, ext),
            y: chamber > 0 ? lerp(0, -50, chamber) : lerp(0, -80, ext),
          },
          backFootTarget: { x: lerp(-14, 6, ext), y: 0 },
          frontElbowBend: 1,
          backElbowBend: -1,
          frontKneeBend: -1,
          backKneeBend: -1,
        };
      }

      case 'roundhouse_kick': {
        // The back leg swings all the way round, unlike the straight-up high kick
        const chamber = windup;
        return {
          hipX: lerp(0, 20, ext),
          hipY: lerp(-61, -65, ext),
          shoulderX: lerp(3, -14, ext),
          shoulderY: lerp(-99, -93, ext),
          headOffsetX: lerp(1, -9, ext),
          headOffsetY: -18,
          frontHandTarget: { x: lerp(24, -36, Math.max(ext, chamber * 0.5)), y: lerp(-100, -72, ext) },
          backHandTarget: { x: 8, y: lerp(-106, -110, ext) },
          frontFootTarget: { x: lerp(17, 10, ext), y: 0 },
          backFootTarget: {
            x: chamber > 0 ? lerp(-16, -30, chamber) : lerp(-16, 78, ext),
            y: chamber > 0 ? lerp(0, -58, chamber) : lerp(0, -116, ext),
          },
          frontElbowBend: 1,
          backElbowBend: 1,
          frontKneeBend: -1,
          backKneeBend: -1,
        };
      }

      case 'air_kick': {
        return {
          hipX: lerp(0, 18, ext),
          hipY: -58,
          shoulderX: lerp(4, -16, ext),
          shoulderY: lerp(-98, -76, ext),
          headOffsetX: -8 * ext,
          headOffsetY: -18,
          frontHandTarget: { x: lerp(26, 6, ext), y: -90 },
          backHandTarget: { x: lerp(-8, -32, ext), y: -88 },
          frontFootTarget: {
            x: lerp(18, 80, ext),
            y: lerp(-16, -58, ext),
          },
          backFootTarget: {
            x: lerp(-14, 44, ext),
            y: lerp(-12, -44, ext),
          },
          frontElbowBend: 1,
          backElbowBend: 1,
          frontKneeBend: -1,
          backKneeBend: -1,
        };
      }

      case 'slide_attack': {
        const slideT = Math.max(windup * 0.72, ext);
        return {
          hipX: lerp(0, 20, ext),
          hipY: lerp(-46, -18, slideT),
          shoulderX: lerp(2, -16, ext),
          shoulderY: lerp(-82, -38, slideT),
          headOffsetX: -4,
          headOffsetY: -16,
          frontHandTarget: { x: 14, y: lerp(-84, -46, slideT) },
          backHandTarget: { x: -24, y: -4 },
          frontFootTarget: {
            x: windup > 0 ? lerp(18, 30, windup) : lerp(30, 84, ext),
            y: -5,
          },
          backFootTarget: { x: lerp(-12, 32, ext), y: -3 },
          frontElbowBend: 1,
          backElbowBend: 1,
          frontKneeBend: -1,
          backKneeBend: -1,
        };
      }

      case 'haymaker': {
        // Wound up from way behind the back, then swung over the top
        return {
          hipX: lerp(-6 * windup, 17, ext),
          hipY: -57 + windup * 5,
          shoulderX: windup > 0 ? lerp(4, -13, windup) : lerp(4, 33, ext),
          shoulderY: -94 + windup * 4,
          headOffsetX: lerp(3, 9, ext),
          headOffsetY: -18,
          frontHandTarget: { x: lerp(28, -8, ext), y: lerp(-106, -92, ext) },
          backHandTarget: {
            x: windup > 0 ? lerp(8, -58, windup) : lerp(10, 90, ext),
            y: windup > 0 ? lerp(-104, -124, windup) : lerp(-104, -112, ext),
          },
          frontFootTarget: { x: lerp(17, 32, ext), y: -windup * 10 },
          backFootTarget: { x: lerp(-16, -20, ext), y: 0 },
          frontElbowBend: 1,
          backElbowBend: -1,
          frontKneeBend: -1,
          backKneeBend: -1,
        };
      }

      case 'lead_hook': {
        // The front arm whips around, with the other glove kept at the chin
        return {
          hipX: lerp(0, 7, ext) - windup * 3,
          hipY: -59,
          shoulderX: lerp(4, 19, ext) - windup * 9,
          shoulderY: -97,
          headOffsetX: 4,
          headOffsetY: -20,
          frontHandTarget: { x: windup > 0 ? lerp(26, 12, windup) : lerp(24, 64, ext), y: windup > 0 ? lerp(-108, -116, windup) : lerp(-116, -112, ext) },
          backHandTarget: { x: 13, y: -112 },
          frontFootTarget: { x: lerp(18, 24, ext), y: 0 },
          backFootTarget: { x: -17, y: 0 },
          frontElbowBend: -1,
          backElbowBend: 1,
          frontKneeBend: -1,
          backKneeBend: -1,
        };
      }

      case 'overhand': {
        // Loops up over the guard and comes down on the head
        return {
          hipX: lerp(0, 15, ext) - windup * 6,
          hipY: -58 + windup * 4,
          shoulderX: windup > 0 ? lerp(4, -9, windup) : lerp(4, 31, ext),
          shoulderY: lerp(-97, -90, ext),
          headOffsetX: lerp(3, 7, ext),
          headOffsetY: -18,
          frontHandTarget: { x: lerp(24, 10, ext), y: lerp(-108, -98, ext) },
          backHandTarget: { x: windup > 0 ? lerp(10, -26, windup) : lerp(10, 86, ext), y: windup > 0 ? lerp(-110, -138, windup) : lerp(-146, -108, ext) },
          frontFootTarget: { x: lerp(18, 31, ext), y: 0 },
          backFootTarget: { x: -17, y: 0 },
          frontElbowBend: 1,
          backElbowBend: -1,
          frontKneeBend: -1,
          backKneeBend: -1,
        };
      }

      case 'body_jab': {
        // Bends the knees and jabs straight at the belly
        const dip = Math.max(windup * 0.85, ext);
        return {
          hipX: lerp(-2, 9, ext) - windup * 3,
          hipY: lerp(-60, -46, dip),
          shoulderX: lerp(5, 22, ext) - windup * 5,
          shoulderY: lerp(-98, -77, dip),
          headOffsetX: 5,
          headOffsetY: -18,
          frontHandTarget: { x: lerp(24 - windup * 10, 75, ext), y: lerp(-92, -77, ext) },
          backHandTarget: { x: 14, y: lerp(-108, -92, dip) },
          frontFootTarget: { x: lerp(19, 27, ext), y: 0 },
          backFootTarget: { x: -17, y: 0 },
          frontElbowBend: 1,
          backElbowBend: 1,
          frontKneeBend: -1,
          backKneeBend: -1,
        };
      }

      case 'liver_shot': {
        // Drops to the side, then digs the front glove up under the ribs
        const dip = Math.max(windup * 0.85, ext);
        return {
          hipX: lerp(-4, 12, ext) - windup * 5,
          hipY: lerp(-60, -42, dip),
          shoulderX: lerp(4, 25, ext) - windup * 9,
          shoulderY: lerp(-98, -72, dip),
          headOffsetX: 6,
          headOffsetY: -17,
          frontHandTarget: { x: windup > 0 ? lerp(24, -2, windup) : lerp(4, 63, ext), y: windup > 0 ? lerp(-96, -48, windup) : lerp(-46, -68, ext) },
          backHandTarget: { x: 16, y: lerp(-108, -88, dip) },
          frontFootTarget: { x: lerp(19, 29, ext), y: 0 },
          backFootTarget: { x: -17, y: 0 },
          frontElbowBend: 1,
          backElbowBend: 1,
          frontKneeBend: -1,
          backKneeBend: -1,
        };
      }

      case 'rising_elbow': {
        // Dips, then drives the point of the elbow up through the chin
        const dip = windup * 12;
        return {
          hipX: lerp(-1, 12, ext),
          hipY: -61 + dip - ext * 4,
          shoulderX: lerp(4, 24, ext) - windup * 3,
          shoulderY: -98 + dip - ext * 5,
          headOffsetX: lerp(3, -4, ext),
          headOffsetY: -20,
          frontHandTarget: { x: lerp(18, 20, ext), y: lerp(-80 + dip, -134, ext) },
          backHandTarget: { x: 12, y: -112 + dip * 0.5 },
          frontFootTarget: { x: lerp(17, 27, ext), y: 0 },
          backFootTarget: { x: -15, y: -ext * 4 },
          frontElbowBend: 1,
          backElbowBend: 1,
          frontKneeBend: -1,
          backKneeBend: -1,
        };
      }

      case 'teep': {
        // The knee rises slowly, then the whole body leans back behind the foot and shoves
        return {
          hipX: lerp(-windup * 5, 34, ext),
          hipY: lerp(-62, -66, ext),
          shoulderX: lerp(-windup * 4, -2, ext),
          shoulderY: lerp(-100, -88, ext),
          headOffsetX: lerp(1, -9, ext),
          headOffsetY: -18,
          frontHandTarget: { x: lerp(24, -30, ext), y: lerp(-120, -58, ext) },
          backHandTarget: { x: lerp(14, 12, ext), y: lerp(-115, -112, ext) },
          frontFootTarget: {
            x: windup > 0 ? lerp(14, 20, windup) : lerp(20, 100, ext),
            y: windup > 0 ? lerp(0, -66, windup) : lerp(0, -84, ext),
          },
          backFootTarget: { x: lerp(-14, 12, ext), y: 0 },
          frontElbowBend: 1,
          backElbowBend: 1,
          frontKneeBend: -1,
          backKneeBend: -1,
        };
      }

      case 'slicing_elbow': {
        // Steps in and whips the elbow flat across the face
        return {
          hipX: lerp(-windup * 3, 14, ext),
          hipY: -60,
          shoulderX: lerp(4 - windup * 8, 31, ext),
          shoulderY: lerp(-99, -103, ext),
          headOffsetX: lerp(2, -7, ext),
          headOffsetY: -19,
          frontHandTarget: { x: lerp(20, 8, ext), y: -114 },
          backHandTarget: { x: lerp(8 - windup * 16, 32, ext), y: lerp(-116, -120, ext) },
          frontFootTarget: { x: lerp(15, 27, ext), y: 0 },
          backFootTarget: { x: -16, y: -ext * 3 },
          frontElbowBend: 1,
          backElbowBend: 1,
          frontKneeBend: -1,
          backKneeBend: -1,
        };
      }

      case 'chopping_elbow': {
        // Rises onto the toes with the arm overhead, then drops the point of the elbow straight down
        const fall = clamp((elapsed - spec.startupMs + 30) / 70, 0, 1);
        const rise = windup > 0 ? windup : 1;
        const drop = windup > 0 && fall <= 0 ? 0 : fall * ext + (windup > 0 ? fall : 0);
        return {
          hipX: lerp(0, 15, Math.max(ext, windup * 0.4)),
          hipY: windup > 0 ? -62 - rise * 9 : lerp(-61, -52, ext),
          shoulderX: lerp(3, 27, Math.max(ext, windup * 0.4)),
          shoulderY: windup > 0 ? -100 - rise * 11 : lerp(-99, -92, ext),
          headOffsetX: lerp(1, 5, ext),
          headOffsetY: -19,
          frontHandTarget: {
            x: windup > 0 ? lerp(20, 12, rise) : lerp(20, 34, drop),
            y: windup > 0 ? lerp(-116, -160, rise) : lerp(-112, -66, drop),
          },
          backHandTarget: { x: lerp(12, -8, ext), y: lerp(-114, -92, ext) },
          frontFootTarget: { x: lerp(15, 30, ext), y: -windup * 6 },
          backFootTarget: { x: -16, y: -windup * 9 },
          frontElbowBend: windup > 0 ? 1 : -1,
          backElbowBend: 1,
          frontKneeBend: -1,
          backKneeBend: -1,
        };
      }

      case 'long_knee': {
        // The hips go through first, with the body stretched back behind the knee
        const lift = Math.max(windup * 0.35, ext);
        return {
          hipX: lerp(-windup * 4, 30, ext),
          hipY: lerp(-61, -68, lift),
          shoulderX: lerp(4, 6, ext),
          shoulderY: lerp(-100, -100, ext),
          headOffsetX: lerp(2, -8, ext),
          headOffsetY: -18,
          frontHandTarget: { x: lerp(34, 40, ext), y: lerp(-120, -84, ext) },
          backHandTarget: { x: lerp(30, -26, ext), y: lerp(-114, -78, ext) },
          frontFootTarget: { x: lerp(14, 8, ext), y: -ext * 4 },
          backFootTarget: { x: lerp(-22 - windup * 12, 36, ext), y: lerp(0, -44, ext) },
          frontElbowBend: 1,
          backElbowBend: 1,
          frontKneeBend: -1,
          backKneeBend: -1,
        };
      }

      case 'shin_high':
      case 'shin_body':
      case 'shin_low': {
        // The back leg swings like a bat, nearly straight, and carries on past the target. The body
        // turns over with it instead of snapping back.
        const { foot, hipY, leanX } = SHIN_KICK_POSES[kind];
        const past = clamp((elapsed - spec.startupMs - spec.activeMs * 0.6) / (recoveryMs * 0.5), 0, 1);
        const settle = clamp((elapsed - spec.startupMs - spec.activeMs - recoveryMs * 0.45) / (recoveryMs * 0.55), 0, 1);
        const swing = windup > 0 ? 0 : 1 - settle;
        const footX = lerp(foot.x, 26, past);
        const footY = lerp(foot.y, foot.y * 0.35 - 8, past);
        return {
          hipX: windup > 0 ? windup * 6 : 20 * swing,
          hipY: windup > 0 ? -60 + windup * 3 : lerp(-61, hipY, swing),
          shoulderX: windup > 0 ? 4 + windup * 9 : lerp(3, lerp(leanX, 4, past), swing),
          shoulderY: windup > 0 ? -97 : lerp(-99, -94, swing),
          headOffsetX: windup > 0 ? 4 : lerp(2, -7, swing * (1 - past)),
          headOffsetY: -19,
          // One arm guards while the other is flung back against the swing
          frontHandTarget: { x: lerp(24, 16, swing), y: lerp(-118, -112, swing) },
          backHandTarget: {
            x: windup > 0 ? lerp(12, 34, windup) : lerp(12, lerp(-44, -14, past), swing),
            y: windup > 0 ? lerp(-114, -104, windup) : lerp(-114, -66, swing),
          },
          frontFootTarget: { x: windup > 0 ? 15 + windup * 5 : lerp(14, 16, swing), y: -swing * 4 },
          backFootTarget: {
            x: windup > 0 ? lerp(-16, -40, windup) : lerp(-16, footX, swing),
            y: windup > 0 ? -windup * 8 : lerp(0, footY, swing),
          },
          frontElbowBend: 1,
          backElbowBend: 1,
          frontKneeBend: -1,
          backKneeBend: -1,
        };
      }

      case 'flying_knee': {
        const lift = Math.max(windup * 0.6, ext);
        return {
          hipX: lerp(0, 16, lift),
          hipY: lerp(-62, -70, lift),
          shoulderX: lerp(6, 2, lift),
          shoulderY: lerp(-100, -106, lift),
          headOffsetX: 3,
          headOffsetY: -20,
          frontHandTarget: { x: lerp(28, 34, lift), y: lerp(-116, -82, lift) },
          backHandTarget: { x: lerp(8, -26, lift), y: lerp(-112, -84, lift) },
          frontFootTarget: { x: lerp(17, 26, lift), y: lerp(-12, -52, lift) },
          backFootTarget: { x: lerp(-15, -34, lift), y: lerp(-8, -22, lift) },
          frontElbowBend: 1,
          backElbowBend: 1,
          frontKneeBend: -1,
          backKneeBend: -1,
        };
      }

      case 'double_round_kick': {
        // One leg to the ribs, then a hop and the other leg higher
        const [secondHitMs] = spec.laterHitsAtMs ?? [0];
        const swing = (hitMs: number): number =>
          elapsed < hitMs
            ? clamp(1 - (hitMs - elapsed) / 85, 0, 1)
            : clamp(1 - (elapsed - hitMs - 55) / 95, 0, 1);
        const first = swing(spec.startupMs);
        const second = Math.min(1, swing(secondHitMs) + (elapsed > secondHitMs ? ext * 0.5 : 0));
        const lift = Math.max(first * 0.5, second);
        return {
          hipX: 12 * Math.max(first, second),
          hipY: -61 - lift * 9,
          shoulderX: lerp(2, -14, lift),
          shoulderY: -97 - lift * 4,
          headOffsetX: lerp(2, -6, lift),
          headOffsetY: -19,
          frontHandTarget: { x: lerp(21, -30, second), y: lerp(-80, -76, second) },
          backHandTarget: { x: lerp(6, -34, first), y: lerp(-84, -72, first) },
          frontFootTarget: { x: lerp(17, 78, second), y: lerp(0, -104, second) },
          backFootTarget: { x: lerp(-16, 76, first), y: lerp(second * -26, -78, first) },
          frontElbowBend: 1,
          backElbowBend: 1,
          frontKneeBend: -1,
          backKneeBend: -1,
        };
      }

      case 'axe_kick': {
        // The straight leg goes right up, then the heel chops down
        const chop = clamp((elapsed - spec.startupMs) / (spec.activeMs * 0.75), 0, 1);
        const isUp = windup > 0;
        const down = ext < 1 && chop >= 1 ? 1 - ext : 0;
        const angle = isUp ? lerp(0.35, -1.45, windup) : lerp(-1.45, -0.2, chop) + down * 1.1;
        const lean = isUp ? windup : 1 - down;
        return {
          hipX: lean * 14,
          hipY: -62 - lean * 3,
          shoulderX: lerp(3, isUp ? -14 : lerp(-14, 8, chop), lean),
          shoulderY: -97,
          headOffsetX: lerp(1, isUp ? -5 : lerp(-5, 5, chop), lean),
          headOffsetY: -19,
          frontHandTarget: { x: lerp(21, 30, lean), y: lerp(-76, -84, lean) },
          backHandTarget: { x: lerp(6, -34, lean), y: lerp(-84, -78, lean) },
          frontFootTarget: {
            x: lerp(17, lean * 14 + Math.cos(angle) * 65, lean),
            y: lerp(0, -65 + Math.sin(angle) * 65, lean),
          },
          backFootTarget: { x: lerp(-14, 4, lean), y: 0 },
          frontElbowBend: 1,
          backElbowBend: 1,
          frontKneeBend: -1,
          backKneeBend: -1,
        };
      }

      case 'cut_kick':
      case 'quick_kick':
      case 'quick_high_kick': {
        // The knee comes up once, then only the shin whips out and back. The foot goes on waiting in
        // the air afterwards, and starts from there when this kick follows another.
        const { foot, hipY, shoulderX, shoulderY } = QUICK_KICK_POSES[kind];
        const lift = windup > 0 && !atk?.fromRaisedLeg ? windup : 1;
        return {
          hipX: lerp(-2, 18, ext),
          hipY: lerp(-61, hipY, ext),
          shoulderX: lerp(-9, shoulderX, ext),
          shoulderY: lerp(-96, shoulderY, ext),
          headOffsetX: lerp(1, -7, ext),
          headOffsetY: -18,
          frontHandTarget: { x: lerp(19, 26, ext), y: lerp(-74, -80, ext) },
          backHandTarget: { x: lerp(4, -36, ext), y: lerp(-82, -76, ext) },
          frontFootTarget: {
            x: ext > 0 ? lerp(RAISED_FOOT.x, foot.x, ext) : lerp(20, RAISED_FOOT.x, lift),
            y: ext > 0 ? lerp(RAISED_FOOT.y, foot.y, ext) : lerp(0, RAISED_FOOT.y, lift),
          },
          backFootTarget: { x: lerp(-5, 0, ext), y: 0 },
          frontElbowBend: 1,
          backElbowBend: 1,
          frontKneeBend: -1,
          backKneeBend: -1,
        };
      }

      case 'tornado_kick': {
        // A full turn in the air with the knees tucked, then the back leg comes round like a whip
        const turn = this.spinTurn();
        const isTurning = windup > 0;
        const sweep = clamp((elapsed - spec.startupMs) / (spec.activeMs * 0.7), 0, 1);
        return {
          hipX: isTurning ? 0 : lerp(0, 16, ext),
          hipY: lerp(-62, -76, Math.max(windup, ext)),
          shoulderX: isTurning ? 8 * turn : lerp(4, -22, ext),
          shoulderY: isTurning ? -108 : lerp(-100, -98, ext),
          headOffsetX: isTurning ? 6 * turn : lerp(2, -10, ext),
          headOffsetY: -18,
          // Arms fling wide in the turn, which is what makes it read as a spin
          frontHandTarget: isTurning ? { x: 50 * turn, y: -100 } : { x: lerp(20, -46, ext), y: -70 },
          backHandTarget: isTurning ? { x: -46 * turn, y: -112 } : { x: lerp(4, 24, ext), y: -86 },
          frontFootTarget: isTurning ? { x: 18 * turn, y: -38 } : { x: lerp(12, 2, ext), y: -40 },
          backFootTarget: isTurning
            ? { x: -20 * turn, y: -24 }
            : { x: lerp(-14, 82, ext), y: lerp(-20, lerp(-116, -78, sweep), ext) },
          frontElbowBend: 1,
          backElbowBend: 1,
          frontKneeBend: -1,
          backKneeBend: -1,
        };
      }

      case 'flying_spin_kick': {
        // Turns once with the knees up, then the near leg whips round with the toes high
        const turn = this.spinTurn();
        const isTurning = windup > 0;
        return {
          hipX: isTurning ? 0 : lerp(0, 14, ext),
          hipY: lerp(-62, -72, Math.max(windup, ext)),
          shoulderX: isTurning ? 9 * turn : lerp(4, -20, ext),
          shoulderY: isTurning ? -106 : lerp(-100, -92, ext),
          headOffsetX: isTurning ? 5 * turn : lerp(2, -11, ext),
          headOffsetY: -17,
          frontHandTarget: isTurning ? { x: 44 * turn, y: -92 } : { x: lerp(20, -50, ext), y: -98 },
          backHandTarget: isTurning ? { x: -42 * turn, y: -104 } : { x: lerp(4, 18, ext), y: -80 },
          frontFootTarget: isTurning ? { x: 20 * turn, y: -44 } : { x: lerp(12, 80, ext), y: lerp(-40, -84, ext) },
          backFootTarget: isTurning ? { x: -18 * turn, y: -30 } : { x: lerp(-14, -10, ext), y: -34 },
          frontElbowBend: 1,
          backElbowBend: 1,
          frontKneeBend: -1,
          backKneeBend: -1,
        };
      }

      case 'heel_drop': {
        // The leg goes straight up past the head, then the heel comes down like an axe
        const raise = windup > 0 ? Math.min(1, windup * 1.5) : 0;
        return {
          hipX: windup > 0 ? raise * 6 : lerp(0, 13, ext),
          hipY: windup > 0 ? -62 - raise * 6 : lerp(-62, -58, ext),
          shoulderX: windup > 0 ? lerp(4, -14, raise) : lerp(4, 0, ext),
          shoulderY: windup > 0 ? lerp(-100, -98, raise) : lerp(-100, -95, ext),
          headOffsetX: windup > 0 ? -4 * raise : 4,
          headOffsetY: -19,
          frontHandTarget: { x: windup > 0 ? lerp(24, -24, raise) : lerp(24, -22, ext), y: -84 },
          backHandTarget: { x: -30, y: windup > 0 ? -104 : -112 },
          frontFootTarget: windup > 0
            ? { x: lerp(16, 40, raise), y: lerp(-10, -146, raise) }
            : { x: lerp(17, 70, ext), y: lerp(-6, -34, ext) },
          backFootTarget: { x: -14, y: windup > 0 ? -12 - raise * 14 : -30 },
          frontElbowBend: 1,
          backElbowBend: 1,
          frontKneeBend: -1,
          backKneeBend: -1,
        };
      }

      case 'hammer_fist':
      case 'flying_elbow': {
        // Arms go right up overhead, then everything folds down onto the opponent's head
        const isElbow = kind === 'flying_elbow';
        const raise = windup > 0 ? Math.min(1, windup * 1.4) : 0;
        const falling = windup > 0 ? 0 : ext;
        return {
          hipX: windup > 0 ? -raise * 3 : lerp(0, -4, falling),
          hipY: windup > 0 ? -62 - raise * 4 : -62,
          shoulderX: windup > 0 ? lerp(4, -4, raise) : lerp(4, 25, falling),
          shoulderY: windup > 0 ? lerp(-100, -104, raise) : lerp(-100, -90, falling),
          headOffsetX: windup > 0 ? 0 : 6 * falling,
          headOffsetY: -19,
          frontHandTarget: windup > 0
            ? { x: lerp(24, -4, raise), y: lerp(-104, -160, raise) }
            : isElbow
              ? { x: lerp(24, 44, falling), y: lerp(-104, -104, falling) }
              : { x: lerp(24, 66, falling), y: lerp(-104, -62, falling) },
          backHandTarget: windup > 0
            ? { x: lerp(8, -14, raise), y: lerp(-106, isElbow ? -112 : -156, raise) }
            : isElbow
              ? { x: lerp(8, -18, falling), y: -98 }
              : { x: lerp(8, 60, falling), y: lerp(-106, -56, falling) },
          frontFootTarget: { x: lerp(14, 6, Math.max(raise, falling)), y: -26 - raise * 8 },
          backFootTarget: { x: lerp(-14, -30, Math.max(raise, falling)), y: -30 - raise * 10 },
          frontElbowBend: isElbow && windup <= 0 ? -1 : 1,
          backElbowBend: 1,
          frontKneeBend: -1,
          backKneeBend: -1,
        };
      }

      case 'dive_punch': {
        // Tips head-down with the legs trailing, and drives one fist at the shins
        const tip = windup > 0 ? windup * 0.5 : lerp(0, 1, ext);
        return {
          hipX: lerp(0, -10, tip),
          hipY: lerp(-62, -64, tip),
          shoulderX: lerp(4, 23, tip),
          shoulderY: lerp(-100, -70, tip),
          headOffsetX: lerp(2, 15, tip),
          headOffsetY: lerp(-20, -10, tip),
          frontHandTarget: windup > 0 ? { x: lerp(24, -10, windup), y: lerp(-100, -92, windup) } : { x: lerp(24, 60, ext), y: lerp(-100, -28, ext) },
          backHandTarget: { x: lerp(8, -24, tip), y: lerp(-104, -88, tip) },
          frontFootTarget: { x: lerp(14, -40, tip), y: lerp(-14, -50, tip) },
          backFootTarget: { x: lerp(-14, -58, tip), y: lerp(-14, -78, tip) },
          frontElbowBend: 1,
          backElbowBend: 1,
          frontKneeBend: -1,
          backKneeBend: -1,
        };
      }

      case 'lunge_punch': {
        // Stretches out into one long line behind the front fist
        const load = windup;
        return {
          hipX: lerp(-load * 6, 14, ext),
          hipY: lerp(-50 + load * 5, -45, ext),
          shoulderX: lerp(-load * 6, 30, ext),
          shoulderY: lerp(-89 + load * 4, -83, ext),
          headOffsetX: lerp(3, 5, ext),
          headOffsetY: -19,
          frontHandTarget: { x: lerp(38 - load * 22, 87, ext), y: lerp(-88, -96, ext) },
          backHandTarget: { x: lerp(8, 10, ext), y: lerp(-62, -62, ext) },
          frontFootTarget: { x: lerp(27, 46, ext), y: -load * 7 },
          backFootTarget: { x: lerp(-33, -44, ext), y: 0 },
          frontElbowBend: 1,
          backElbowBend: 1,
          frontKneeBend: -1,
          backKneeBend: -1,
        };
      }

      case 'reverse_punch': {
        // Sinks into the stance, and the hip throws the back fist through on a level line
        const load = windup;
        return {
          hipX: lerp(-load * 4, 10, ext),
          hipY: lerp(-50 + load * 3, -44, ext),
          shoulderX: lerp(-load * 7, 23, ext),
          shoulderY: lerp(-89 + load * 4, -79, ext),
          headOffsetX: lerp(3, 4, ext),
          headOffsetY: -20,
          frontHandTarget: { x: lerp(40, 4, ext), y: lerp(-88, -58, ext) },
          backHandTarget: { x: lerp(8 - load * 16, 81, ext), y: lerp(-62, -78, ext) },
          frontFootTarget: { x: lerp(27, 38, ext), y: 0 },
          backFootTarget: { x: lerp(-33, -38, ext), y: 0 },
          frontElbowBend: 1,
          backElbowBend: 1,
          frontKneeBend: -1,
          backKneeBend: -1,
        };
      }

      case 'knife_hand': {
        // The open hand starts behind the ear and chops in level at the neck
        const load = windup;
        return {
          hipX: lerp(-load * 3, 9, ext),
          hipY: -53,
          shoulderX: lerp(-load * 7, 19, ext),
          shoulderY: -92,
          headOffsetX: 3,
          headOffsetY: -19,
          frontHandTarget: { x: lerp(38, 6, ext), y: lerp(-90, -66, ext) },
          backHandTarget: windup > 0 ? { x: lerp(8, -20, load), y: lerp(-64, -120, load) } : { x: lerp(8, 74, ext), y: lerp(-70, -110, ext) },
          frontFootTarget: { x: lerp(27, 34, ext), y: 0 },
          backFootTarget: { x: -31, y: 0 },
          frontElbowBend: 1,
          backElbowBend: windup > 0 ? -1 : 1,
          frontKneeBend: -1,
          backKneeBend: -1,
        };
      }

      case 'double_punch': {
        // Both fists at once, one to the head and one to the ribs
        const load = windup;
        return {
          hipX: lerp(-load * 5, 13, ext),
          hipY: lerp(-50 + load * 4, -49, ext),
          shoulderX: lerp(-load * 8, 25, ext),
          shoulderY: lerp(-89, -86, ext),
          headOffsetX: 3,
          headOffsetY: -19,
          frontHandTarget: { x: lerp(36 - load * 40, 79, ext), y: lerp(-88 + load * 24, -112, ext) },
          backHandTarget: { x: lerp(8 - load * 16, 78, ext), y: lerp(-64, -66, ext) },
          frontFootTarget: { x: lerp(27, 40, ext), y: 0 },
          backFootTarget: { x: -35, y: 0 },
          frontElbowBend: 1,
          backElbowBend: 1,
          frontKneeBend: -1,
          backKneeBend: -1,
        };
      }

      case 'snap_kick': {
        // Knee first, then the foot flicks out and straight back
        return {
          hipX: lerp(0, 13, ext),
          hipY: lerp(-54, -61, Math.max(windup, ext)),
          shoulderX: lerp(-1, -5, ext),
          shoulderY: lerp(-91, -96, Math.max(windup, ext)),
          headOffsetX: 2,
          headOffsetY: -19,
          frontHandTarget: { x: lerp(38, 22, ext), y: -86 },
          backHandTarget: { x: 6, y: -66 },
          frontFootTarget: { x: lerp(24, 10, Math.max(windup, ext)), y: 0 },
          backFootTarget: windup > 0
            ? { x: lerp(-33, 20, windup), y: lerp(0, -46, windup) }
            : { x: lerp(20, 78, ext), y: lerp(-46, -84, ext) },
          frontElbowBend: 1,
          backElbowBend: 1,
          frontKneeBend: -1,
          backKneeBend: -1,
        };
      }

      case 'foot_sweep': {
        // The back foot scythes across just above the floor
        const sweep = clamp((elapsed - spec.startupMs) / spec.activeMs, 0, 1);
        return {
          hipX: lerp(0, 9, ext),
          hipY: lerp(-50, -48, Math.max(windup, ext)),
          shoulderX: lerp(-1 + windup * 9, -8, ext),
          shoulderY: lerp(-89, -86, ext),
          headOffsetX: 3,
          headOffsetY: -19,
          frontHandTarget: { x: lerp(40, 26, ext), y: lerp(-88, -100, ext) },
          backHandTarget: { x: lerp(8, -34, ext), y: lerp(-62, -74, ext) },
          frontFootTarget: { x: lerp(27, 6, Math.max(windup * 0.6, ext)), y: 0 },
          backFootTarget: windup > 0 ? { x: lerp(-33, -40, windup), y: -windup * 5 } : { x: lerp(-33, lerp(62, 74, sweep), ext), y: -9 * ext },
          frontElbowBend: 1,
          backElbowBend: 1,
          frontKneeBend: -1,
          backKneeBend: -1,
        };
      }

      case 'open_slap': {
        // A loose, open hand swings round from low behind the hip
        return {
          hipX: lerp(-windup * 4, 9, ext),
          hipY: -56,
          shoulderX: lerp(5 - windup * 10, 21, ext),
          shoulderY: -93,
          headOffsetX: 3,
          headOffsetY: -19,
          frontHandTarget: { x: lerp(34, -10, ext), y: lerp(-98, -64, ext) },
          backHandTarget: windup > 0 ? { x: lerp(-8, -40, windup), y: lerp(-70, -78, windup) } : { x: lerp(8, 76, ext), y: lerp(-80, -114, ext) },
          frontFootTarget: { x: lerp(20, 32, ext), y: 0 },
          backFootTarget: { x: -30, y: 0 },
          frontElbowBend: 1,
          backElbowBend: 1,
          frontKneeBend: -1,
          backKneeBend: -1,
        };
      }

      case 'ear_clap': {
        // Both arms open wide, then the palms meet on the ears
        const open = windup;
        return {
          hipX: lerp(-open * 5, 14, ext),
          hipY: lerp(-57, -62, ext),
          shoulderX: lerp(4 - open * 8, 22, ext),
          shoulderY: lerp(-94, -101, ext),
          headOffsetX: 2,
          headOffsetY: -20,
          frontHandTarget: windup > 0 ? { x: lerp(30, 24, open), y: lerp(-96, -150, open) } : { x: lerp(24, 70, ext), y: lerp(-100, -127, ext) },
          backHandTarget: windup > 0 ? { x: lerp(-6, -46, open), y: lerp(-70, -116, open) } : { x: lerp(0, 66, ext), y: lerp(-80, -113, ext) },
          frontFootTarget: { x: lerp(20, 34, ext), y: 0 },
          backFootTarget: { x: lerp(-30, -26, ext), y: 0 },
          frontElbowBend: 1,
          backElbowBend: 1,
          frontKneeBend: -1,
          backKneeBend: -1,
        };
      }

      case 'diving_headbutt': {
        // The whole body tips flat and drives in behind the head, arms swept back
        const load = windup;
        return {
          hipX: lerp(-load * 8, 6, ext),
          hipY: lerp(-56 + load * 8, -60, ext),
          shoulderX: lerp(4 + load * 4, 42, ext),
          shoulderY: lerp(-93 + load * 14, -72, ext),
          headOffsetX: lerp(4 + load * 6, 20, ext),
          headOffsetY: lerp(-19 + load * 4, -5, ext),
          frontHandTarget: { x: lerp(30 - load * 36, -8, ext), y: lerp(-90 + load * 24, -72, ext) },
          backHandTarget: { x: lerp(-4 - load * 26, -14, ext), y: lerp(-72, -56, ext) },
          frontFootTarget: { x: lerp(20, 32, ext), y: 0 },
          backFootTarget: { x: lerp(-28, -46, ext), y: -ext * 6 },
          frontElbowBend: 1,
          backElbowBend: 1,
          frontKneeBend: -1,
          backKneeBend: -1,
        };
      }

      case 'cartwheel': {
        const turn = clamp(elapsed / (spec.startupMs + spec.activeMs), 0, 1);
        return this.computeTumblePose(turn * Math.PI * 2, 0.62);
      }

      case 'flip_kick': {
        // Throws itself over backward, one leg leading up into the target
        const isWindingUp = elapsed < spec.startupMs;
        const flip = clamp((elapsed - spec.startupMs) / (spec.activeMs * 0.6), 0, 1);
        const lean = isWindingUp ? -windup * 0.55 : lerp(-0.55, -1.75, flip);
        const done = clamp((elapsed - spec.startupMs - spec.activeMs) / Math.max(1, recoveryMs), 0, 1);
        const pose = this.computeTumblePose(done > 0 ? lerp(-1.75, -Math.PI * 2, done) : lean, 0.5);
        if (done > 0) {
          return pose;
        }
        const out = isWindingUp ? 0 : 1;
        return {
          ...pose,
          frontHandTarget: { x: pose.shoulderX - 30, y: pose.shoulderY + 22 },
          backHandTarget: { x: pose.shoulderX - 12, y: pose.shoulderY + 38 },
          frontFootTarget: { x: pose.hipX + lerp(20, 60, out), y: pose.hipY + lerp(42, lerp(-4, -28, flip), out) },
          backFootTarget: { x: pose.hipX + lerp(-20, 22, out), y: pose.hipY + lerp(38, 34, out) },
        };
      }

      case 'crescent_kick': {
        // A full turn on one foot, arms thrown wide, and the leg fans across the face
        const turn = this.spinTurn();
        const isTurning = windup > 0;
        const fan = clamp((elapsed - spec.startupMs) / spec.activeMs, 0, 1);
        return {
          hipX: isTurning ? 0 : lerp(0, 14, ext),
          hipY: isTurning ? -58 : lerp(-58, -66, ext),
          shoulderX: isTurning ? 8 * turn : lerp(4, -4, ext),
          shoulderY: isTurning ? -93 : lerp(-94, -100, ext),
          headOffsetX: isTurning ? 5 * turn : lerp(4, -3, ext),
          headOffsetY: -19,
          frontHandTarget: isTurning ? { x: 44 * turn, y: -84 } : { x: lerp(30, -48, ext), y: lerp(-90, -112, ext) },
          backHandTarget: isTurning ? { x: -44 * turn, y: -96 } : { x: lerp(-10, 34, ext), y: lerp(-70, -78, ext) },
          frontFootTarget: { x: isTurning ? 18 * turn : lerp(20, 8, ext), y: 0 },
          backFootTarget: isTurning
            ? { x: -30 * turn, y: -windup * 26 }
            : { x: lerp(-28, lerp(76, 66, fan), ext), y: lerp(0, lerp(-92, -114, fan), ext) },
          frontElbowBend: 1,
          backElbowBend: 1,
          frontKneeBend: -1,
          backKneeBend: -1,
        };
      }

      case 'compass_kick': {
        // Turns away, folds down to the hands, and the straight back leg wheels over the top
        const turn = this.spinTurn();
        const fold = windup > 0 ? windup : ext;
        const isTurning = windup > 0;
        const wheel = clamp((elapsed - spec.startupMs) / spec.activeMs, 0, 1);
        return {
          hipX: lerp(0, 6, fold),
          hipY: lerp(-58, -65, fold),
          shoulderX: lerp(4, -22, fold),
          shoulderY: lerp(-94, -40, fold),
          headOffsetX: lerp(4 * turn, -13, fold),
          headOffsetY: lerp(-19, 14, fold),
          frontHandTarget: { x: lerp(30, -4, fold), y: lerp(-90, 0, fold) },
          backHandTarget: { x: lerp(-10, -40, fold), y: lerp(-70, 0, fold) },
          frontFootTarget: { x: lerp(20, 16, fold), y: 0 },
          backFootTarget: isTurning
            ? { x: lerp(-28, -56, windup), y: -windup * 44 }
            : { x: lerp(-28, lerp(50, 66, wheel), ext), y: lerp(0, lerp(-114, -92, wheel), ext) },
          frontElbowBend: 1,
          backElbowBend: 1,
          frontKneeBend: -1,
          backKneeBend: -1,
        };
      }

      case 'handstand_kick': {
        // Drops onto one hand and kicks out level while upside down
        const tip = windup > 0 ? windup : ext;
        const kick = windup > 0 ? 0 : ext;
        const pose = this.computeTumblePose(lerp(0.1, 2.7, tip), 0.5);
        return {
          ...pose,
          backHandTarget: { x: lerp(-8, 2, tip), y: lerp(-70, 0, tip) },
          frontHandTarget: { x: lerp(32, 34, tip), y: lerp(-90, -44, tip) },
          frontFootTarget: {
            x: lerp(pose.frontFootTarget.x, 76, kick),
            y: lerp(pose.frontFootTarget.y, -92, kick),
          },
          backFootTarget: {
            x: lerp(pose.backFootTarget.x, -34, kick),
            y: lerp(pose.backFootTarget.y, -118, kick),
          },
        };
      }

      case 'low_spin': {
        // Sits down onto one hand while the straight leg sweeps all the way round
        const sink = windup > 0 ? windup : ext;
        const isTurning = windup > 0;
        const sweep = clamp((elapsed - spec.startupMs) / spec.activeMs, 0, 1);
        return {
          hipX: lerp(0, 2, sink),
          hipY: lerp(-58, -27, sink),
          shoulderX: lerp(4, -18, sink),
          shoulderY: lerp(-94, -58, sink),
          headOffsetX: lerp(4, 2, sink),
          headOffsetY: -19,
          frontHandTarget: { x: lerp(30, 22, sink), y: lerp(-90, -72, sink) },
          backHandTarget: { x: lerp(-10, -40, sink), y: lerp(-70, 0, sink) },
          frontFootTarget: { x: lerp(20, 6, sink), y: 0 },
          backFootTarget: isTurning
            ? { x: lerp(-28, -52, windup), y: -4 }
            : { x: lerp(-28, lerp(68, 58, sweep), ext), y: -6 * ext },
          frontElbowBend: 1,
          backElbowBend: 1,
          frontKneeBend: -1,
          backKneeBend: -1,
        };
      }

      case 'scissor_takedown': {
        // Leaps in sideways, clamps a leg on each side of theirs, and lands on both hands
        const leap = windup;
        const close = clamp((elapsed - spec.startupMs) / spec.activeMs, 0, 1);
        const flat = windup > 0 ? leap * 0.6 : ext;
        return {
          hipX: lerp(0, 24, flat),
          hipY: lerp(-58, -27, flat) - Math.sin(leap * Math.PI) * 14,
          shoulderX: lerp(4, -11, flat),
          shoulderY: lerp(-94, -42, flat) - Math.sin(leap * Math.PI) * 10,
          headOffsetX: lerp(4, -11, flat),
          headOffsetY: lerp(-19, -16, flat),
          frontHandTarget: { x: lerp(30, 0, flat), y: lerp(-90, 0, flat) },
          backHandTarget: { x: lerp(-10, -38, flat), y: lerp(-70, 0, flat) },
          frontFootTarget: { x: lerp(20, 82, flat), y: lerp(0, lerp(-52, -26, close), flat) },
          backFootTarget: { x: lerp(-28, 86, flat), y: lerp(0, -4, flat) },
          frontElbowBend: 1,
          backElbowBend: 1,
          frontKneeBend: -1,
          backKneeBend: -1,
        };
      }

      case 'bow_punch': {
        // From horse stance the hips turn into a long bow stance and carry the fist all the way through
        return {
          hipX: lerp(-2 - windup * 7, 17, ext),
          hipY: lerp(-45 + windup * 4, -41, ext),
          shoulderX: lerp(-windup * 12, 28, ext),
          shoulderY: lerp(-83 + windup * 4, -77, ext),
          headOffsetX: 3,
          headOffsetY: -20,
          frontHandTarget: { x: lerp(43, 12, ext), y: lerp(-90, -54, ext) },
          backHandTarget: { x: lerp(4 - windup * 22, 86, ext), y: lerp(-58, -86, ext) },
          frontFootTarget: { x: lerp(34, 50, ext), y: 0 },
          backFootTarget: { x: lerp(-36, -44, ext), y: 0 },
          frontElbowBend: 1,
          backElbowBend: 1,
          frontKneeBend: -1,
          backKneeBend: -1,
        };
      }

      case 'cannon_fist': {
        // Drops very low, then the whole arm swings up from the floor like a cannon
        const load = windup;
        return {
          hipX: lerp(-2 - load * 6, 13, ext),
          hipY: lerp(-45 + load * 11, -55, ext),
          shoulderX: lerp(load * 2, 22, ext),
          shoulderY: lerp(-83 + load * 16, -92, ext),
          headOffsetX: 2,
          headOffsetY: lerp(-20, -19, ext),
          frontHandTarget: { x: lerp(43, -18, ext), y: lerp(-90, -72, ext) },
          backHandTarget: { x: lerp(4 - load * 40, 64, ext), y: lerp(-58 + load * 24, -132, ext) },
          frontFootTarget: { x: lerp(34, 40, ext), y: 0 },
          backFootTarget: { x: lerp(-36, -34, ext), y: 0 },
          frontElbowBend: 1,
          backElbowBend: 1,
          frontKneeBend: -1,
          backKneeBend: -1,
        };
      }

      case 'tiger_claw': {
        // Both claws come up, and the back one rakes down the face
        const rake = clamp((elapsed - spec.startupMs) / spec.activeMs, 0, 1);
        return {
          hipX: lerp(-2 - windup * 4, 12, ext),
          hipY: -46,
          shoulderX: lerp(-windup * 8, 23, ext),
          shoulderY: -84,
          headOffsetX: 3,
          headOffsetY: -20,
          frontHandTarget: { x: lerp(43, 30, ext), y: lerp(-90, -66, ext) },
          backHandTarget: windup > 0
            ? { x: lerp(4, -8, windup), y: lerp(-58, -124, windup) }
            : { x: lerp(4, lerp(72, 76, rake), ext), y: lerp(-58, lerp(-124, -96, rake), ext) },
          frontFootTarget: { x: lerp(34, 44, ext), y: 0 },
          backFootTarget: { x: -37, y: 0 },
          frontElbowBend: 1,
          backElbowBend: windup > 0 ? -1 : 1,
          frontKneeBend: -1,
          backKneeBend: -1,
        };
      }

      case 'crane_beak': {
        // Rises light and narrow onto the back leg, and pecks with bunched fingertips
        const rise = Math.max(windup, ext);
        return {
          hipX: lerp(-2, 2, ext),
          hipY: lerp(-46, -60, rise),
          shoulderX: lerp(0, 13, ext),
          shoulderY: lerp(-84, -98, rise),
          headOffsetX: 2,
          headOffsetY: -20,
          frontHandTarget: { x: lerp(43 - windup * 16, 70, ext), y: lerp(-90 - windup * 26, -101, ext) },
          backHandTarget: { x: lerp(4, -36, rise), y: lerp(-58, -114, rise) },
          frontFootTarget: { x: lerp(32, 16, rise), y: -rise * 7 },
          backFootTarget: { x: lerp(-34, -10, rise), y: 0 },
          frontElbowBend: 1,
          backElbowBend: 1,
          frontKneeBend: -1,
          backKneeBend: -1,
        };
      }

      case 'tiger_palms': {
        // Both claws gather at the hip, then drive out one above the other
        return {
          hipX: lerp(-2 - windup * 9, 18, ext),
          hipY: lerp(-45 + windup * 4, -42, ext),
          shoulderX: lerp(-windup * 13, 29, ext),
          shoulderY: lerp(-83 + windup * 3, -78, ext),
          headOffsetX: 2,
          headOffsetY: -20,
          frontHandTarget: { x: lerp(40 - windup * 44, 77, ext), y: lerp(-88 + windup * 14, -103, ext) },
          backHandTarget: { x: lerp(4 - windup * 18, 76, ext), y: lerp(-58, -60, ext) },
          frontFootTarget: { x: lerp(34, 51, ext), y: 0 },
          backFootTarget: { x: lerp(-36, -42, ext), y: 0 },
          frontElbowBend: 1,
          backElbowBend: 1,
          frontKneeBend: -1,
          backKneeBend: -1,
        };
      }

      case 'low_hammer': {
        // The fist goes up high and the whole stance drops with it onto their leg
        return {
          hipX: lerp(-2, 8, ext),
          hipY: lerp(-46 - windup * 8, -31, ext),
          shoulderX: lerp(-windup * 3, 25, ext),
          shoulderY: lerp(-84 - windup * 8, -62, ext),
          headOffsetX: lerp(2, 6, ext),
          headOffsetY: -19,
          frontHandTarget: { x: lerp(43, 2, ext), y: lerp(-90, -52, ext) },
          backHandTarget: windup > 0 ? { x: lerp(4, -6, windup), y: lerp(-58, -142, windup) } : { x: lerp(4, 61, ext), y: lerp(-58, -26, ext) },
          frontFootTarget: { x: lerp(34, 43, ext), y: 0 },
          backFootTarget: { x: -38, y: 0 },
          frontElbowBend: 1,
          backElbowBend: 1,
          frontKneeBend: -1,
          backKneeBend: -1,
        };
      }

      case 'long_hammer': {
        // The straight arm wheels up behind and comes over the top like a sledgehammer
        const wheel = lerp(2.5, 5.1, windup);
        const hand = { x: Math.cos(wheel) * 56, y: Math.sin(wheel) * 56 };
        const shoulderX = lerp(-windup * 10, 25, ext);
        const shoulderY = lerp(-84 - windup * 6, -84, ext);
        return {
          hipX: lerp(-2 - windup * 6, 14, ext),
          hipY: lerp(-46 - windup * 6, -45, ext),
          shoulderX,
          shoulderY,
          headOffsetX: 3,
          headOffsetY: -20,
          frontHandTarget: { x: lerp(43, -14, ext), y: lerp(-90, -62, ext) },
          backHandTarget: windup > 0 ? { x: shoulderX + hand.x, y: shoulderY + hand.y } : { x: lerp(4, 79, ext), y: lerp(-58, -102, ext) },
          frontFootTarget: { x: lerp(34, 45, ext), y: 0 },
          backFootTarget: { x: -37, y: 0 },
          frontElbowBend: 1,
          backElbowBend: 1,
          frontKneeBend: -1,
          backKneeBend: -1,
        };
      }

      case 'shadow_kick': {
        // The hands flash high to draw the eyes, and hide the short kick underneath
        const kick = Math.max(windup, ext);
        return {
          hipX: lerp(-2, 8, ext),
          hipY: lerp(-46, -56, kick),
          shoulderX: lerp(0, 3, ext),
          shoulderY: lerp(-84, -93, kick),
          headOffsetX: 2,
          headOffsetY: -20,
          frontHandTarget: { x: lerp(43, 56, kick), y: lerp(-90, -120, kick) },
          backHandTarget: { x: lerp(4, 48, kick), y: lerp(-58, -108, kick) },
          frontFootTarget: { x: lerp(32, 8, kick), y: 0 },
          backFootTarget: windup > 0 ? { x: lerp(-34, 4, windup), y: lerp(0, -20, windup) } : { x: lerp(-34, 71, ext), y: lerp(0, -27, ext) },
          frontElbowBend: 1,
          backElbowBend: 1,
          frontKneeBend: -1,
          backKneeBend: -1,
        };
      }

      case 'tiger_tail': {
        // Turns, drops both hands to the floor, and the heel shoots up and out behind
        const fold = windup > 0 ? windup : ext;
        return {
          hipX: lerp(-2, 19, fold),
          hipY: lerp(-46, -60, fold),
          shoulderX: lerp(0, -13, fold),
          shoulderY: lerp(-84, -42, fold),
          headOffsetX: lerp(2, -17, fold),
          headOffsetY: lerp(-20, 4, fold),
          frontHandTarget: { x: lerp(43, 0, fold), y: lerp(-90, 0, fold) },
          backHandTarget: { x: lerp(4, -30, fold), y: lerp(-58, 0, fold) },
          frontFootTarget: windup > 0 ? { x: lerp(32, 24, windup), y: -windup * 34 } : { x: lerp(32, 82, ext), y: lerp(0, -80, ext) },
          backFootTarget: { x: lerp(-34, 8, fold), y: 0 },
          frontElbowBend: 1,
          backElbowBend: 1,
          frontKneeBend: -1,
          backKneeBend: -1,
        };
      }

      case 'crane_wing': {
        // Turns right round and opens the arm out flat, like a wing
        const turn = this.spinTurn();
        const isTurning = windup > 0;
        return {
          hipX: isTurning ? 2 : lerp(0, 10, ext),
          hipY: isTurning ? -54 : lerp(-50, -52, ext),
          shoulderX: isTurning ? 7 * turn : lerp(2, 16, ext),
          shoulderY: isTurning ? -91 : lerp(-87, -89, ext),
          headOffsetX: isTurning ? 5 * turn : 2,
          headOffsetY: -20,
          frontHandTarget: isTurning ? { x: 30 * turn, y: -76 } : { x: lerp(34, 74, ext), y: lerp(-92, -102, ext) },
          backHandTarget: isTurning ? { x: -34 * turn, y: -98 } : { x: lerp(20, -38, ext), y: lerp(-80, -108, ext) },
          frontFootTarget: isTurning ? { x: 22 * turn, y: -windup * 6 } : { x: lerp(28, 35, ext), y: 0 },
          backFootTarget: { x: isTurning ? -24 * turn : lerp(-32, -27, ext), y: 0 },
          frontElbowBend: 1,
          backElbowBend: 1,
          frontKneeBend: -1,
          backKneeBend: -1,
        };
      }

      case 'windmill_fist': {
        // The front arm swings down past the knee and all the way over, chasing the back one
        const wheel = lerp(1.2, 5.3, windup);
        const shoulderX = lerp(2 - windup * 8, 23, ext);
        const shoulderY = lerp(-86 - windup * 5, -85, ext);
        return {
          hipX: lerp(-windup * 5, 13, ext),
          hipY: lerp(-49 - windup * 3, -47, ext),
          shoulderX,
          shoulderY,
          headOffsetX: 3,
          headOffsetY: -20,
          frontHandTarget: windup > 0
            ? { x: shoulderX + Math.cos(wheel) * 55, y: shoulderY + Math.sin(wheel) * 55 }
            : { x: lerp(34, 78, ext), y: lerp(-92, -106, ext) },
          backHandTarget: { x: lerp(20, -26, Math.max(windup, ext)), y: lerp(-80, -58, Math.max(windup, ext)) },
          frontFootTarget: { x: lerp(29, 43, ext), y: 0 },
          backFootTarget: { x: -35, y: 0 },
          frontElbowBend: 1,
          backElbowBend: 1,
          frontKneeBend: -1,
          backKneeBend: -1,
        };
      }

      case 'iron_broom': {
        // Drops right onto the back heel, and the long front leg brushes all the way round
        const sink = Math.max(windup, ext);
        const sweep = clamp((elapsed - spec.startupMs) / spec.activeMs, 0, 1);
        return {
          hipX: lerp(0, -4, sink),
          hipY: lerp(-50, -25, sink),
          shoulderX: lerp(2, 5, sink),
          shoulderY: lerp(-87, -61, sink),
          headOffsetX: 4,
          headOffsetY: -19,
          frontHandTarget: { x: lerp(34, 40, sink), y: lerp(-92, -72, sink) },
          backHandTarget: { x: lerp(20, -42, sink), y: lerp(-80, -84, sink) },
          frontFootTarget: windup > 0
            ? { x: lerp(29, 58 * Math.cos(windup * Math.PI), windup), y: -4 }
            : { x: lerp(29, lerp(66, 58, sweep), ext), y: -4 * ext },
          backFootTarget: { x: lerp(-33, -12, sink), y: 0 },
          frontElbowBend: 1,
          backElbowBend: 1,
          frontKneeBend: -1,
          backKneeBend: -1,
        };
      }

      case 'butterfly_kick': {
        // Flies flat, face down, with the legs wheeling over one after the other
        const flat = windup > 0 ? windup : ext;
        const wheel = clamp((elapsed - spec.startupMs) / (spec.activeMs * 0.6), 0, 1);
        const swing = Math.sin(wheel * Math.PI);
        return {
          hipX: lerp(0, 6, flat),
          hipY: lerp(-62, -80, flat),
          shoulderX: lerp(4, -29, flat),
          shoulderY: lerp(-99, -70, flat),
          headOffsetX: lerp(3, -18, flat),
          headOffsetY: lerp(-20, -4, flat),
          frontHandTarget: { x: lerp(28, -46, flat), y: lerp(-96, -24, flat) },
          backHandTarget: { x: lerp(8, -62, flat), y: lerp(-92, -112, flat) },
          frontFootTarget: windup > 0
            ? { x: lerp(18, 26, windup), y: lerp(-10, -28, windup) }
            : { x: lerp(18, 68, ext), y: lerp(-10, lerp(-76, -96, wheel), ext) },
          backFootTarget: windup > 0
            ? { x: lerp(-14, 28, windup), y: lerp(-10, -128, windup) }
            : { x: lerp(-14, 34, ext), y: lerp(-10, -126 + swing * 74, ext) },
          frontElbowBend: 1,
          backElbowBend: 1,
          frontKneeBend: -1,
          backKneeBend: -1,
        };
      }

      case 'donkey_kick': {
        // Spins round, plants both hands on the floor, and both heels shoot out behind
        const turn = this.spinTurn();
        const isTurning = windup > 0;
        return {
          hipX: isTurning ? 2 : lerp(0, 26, ext),
          hipY: isTurning ? -58 + windup * 10 : lerp(-50, -68, ext),
          shoulderX: isTurning ? 8 * turn : lerp(0, -8, ext),
          shoulderY: isTurning ? -94 + windup * 26 : lerp(-76, -44, ext),
          headOffsetX: isTurning ? 4 * turn : lerp(0, -15, ext),
          headOffsetY: isTurning ? lerp(-20, -10, windup) : lerp(-14, 6, ext),
          frontHandTarget: isTurning ? { x: 24 * turn, y: lerp(-84, -34, windup) } : { x: lerp(10, -2, ext), y: lerp(-40, 0, ext) },
          backHandTarget: isTurning ? { x: -20 * turn, y: lerp(-86, -34, windup) } : { x: lerp(-10, -26, ext), y: lerp(-40, 0, ext) },
          frontFootTarget: isTurning ? { x: 17 * turn, y: 0 } : { x: lerp(17, 90, ext), y: lerp(0, -88, ext) },
          backFootTarget: isTurning ? { x: -14 * turn, y: 0 } : { x: lerp(-14, 88, ext), y: lerp(0, -70, ext) },
          frontElbowBend: 1,
          backElbowBend: 1,
          frontKneeBend: -1,
          backKneeBend: -1,
        };
      }

      case 'jump_back_kick': {
        // Hops with the knees tucked while turning, then one heel drives straight back
        const turn = this.spinTurn();
        const isTurning = windup > 0;
        return {
          hipX: isTurning ? 2 : lerp(0, 24, ext),
          hipY: isTurning ? lerp(-60, -78, windup) : lerp(-62, -84, ext),
          shoulderX: isTurning ? 8 * turn : lerp(3, -12, ext),
          shoulderY: isTurning ? lerp(-97, -112, windup) : lerp(-98, -98, ext),
          headOffsetX: isTurning ? 5 * turn : lerp(2, -16, ext),
          headOffsetY: lerp(-20, -11, ext),
          frontHandTarget: isTurning ? { x: 30 * turn, y: -96 } : { x: lerp(20, -36, ext), y: lerp(-84, -72, ext) },
          backHandTarget: isTurning ? { x: -26 * turn, y: -98 } : { x: lerp(4, -24, ext), y: lerp(-88, -64, ext) },
          frontFootTarget: isTurning ? { x: 18 * turn, y: -windup * 44 } : { x: lerp(17, 90, ext), y: lerp(0, -86, ext) },
          backFootTarget: isTurning ? { x: -16 * turn, y: -windup * 30 } : { x: lerp(-14, 10, ext), y: lerp(0, -34, ext) },
          frontElbowBend: 1,
          backElbowBend: 1,
          frontKneeBend: -1,
          backKneeBend: -1,
        };
      }

      case 'wheel_kick': {
        // Leans right back as the straight leg wheels over from behind to in front
        const turn = this.spinTurn();
        const isTurning = windup > 0;
        const wheel = clamp((elapsed - spec.startupMs) / spec.activeMs, 0, 1);
        return {
          hipX: isTurning ? 0 : lerp(0, 15, ext),
          hipY: isTurning ? -58 : lerp(-60, -64, ext),
          shoulderX: isTurning ? 7 * turn : lerp(3, -25, ext),
          shoulderY: isTurning ? -92 : lerp(-97, -78, ext),
          headOffsetX: isTurning ? 5 * turn : lerp(2, -16, ext),
          headOffsetY: lerp(-20, -11, ext),
          frontHandTarget: isTurning ? { x: 46 * turn, y: -90 } : { x: lerp(20, -52, ext), y: lerp(-84, -28, ext) },
          backHandTarget: isTurning ? { x: -42 * turn, y: -96 } : { x: lerp(4, 8, ext), y: lerp(-88, -52, ext) },
          frontFootTarget: isTurning ? { x: 20 * turn, y: -windup * 20 } : { x: lerp(17, lerp(58, 78, wheel), ext), y: lerp(0, lerp(-124, -96, wheel), ext) },
          backFootTarget: { x: isTurning ? -15 * turn : lerp(-14, 2, ext), y: 0 },
          frontElbowBend: 1,
          backElbowBend: 1,
          frontKneeBend: -1,
          backKneeBend: -1,
        };
      }

      case 'spin_axe_kick': {
        // Turns with the leg climbing, then the heel chops down from above the head
        const turn = this.spinTurn();
        const isTurning = windup > 0;
        const chop = clamp((elapsed - spec.startupMs) / (spec.activeMs * 0.8), 0, 1);
        return {
          hipX: isTurning ? 0 : lerp(0, 16, ext),
          hipY: isTurning ? -62 : lerp(-62, -64, ext),
          shoulderX: isTurning ? 7 * turn : lerp(3, -8, ext),
          shoulderY: isTurning ? -98 : lerp(-99, -98, ext),
          headOffsetX: isTurning ? 5 * turn : lerp(2, -5, ext),
          headOffsetY: -19,
          frontHandTarget: isTurning ? { x: 34 * turn, y: -96 } : { x: lerp(20, 14, ext), y: lerp(-90, -72, ext) },
          backHandTarget: isTurning ? { x: -30 * turn, y: -100 } : { x: lerp(4, -44, ext), y: lerp(-90, -80, ext) },
          frontFootTarget: isTurning ? { x: 20 * turn, y: -windup * 70 } : { x: lerp(17, lerp(40, 76, chop), ext), y: lerp(0, lerp(-130, -86, chop), ext) },
          backFootTarget: { x: isTurning ? -14 * turn : lerp(-14, 2, ext), y: 0 },
          frontElbowBend: 1,
          backElbowBend: 1,
          frontKneeBend: -1,
          backKneeBend: -1,
        };
      }

      case 'spin_sweep': {
        // Drops into the turn, and the long leg scythes round just off the floor
        const turn = this.spinTurn();
        const isTurning = windup > 0;
        return {
          hipX: isTurning ? 0 : lerp(0, 12, ext),
          hipY: isTurning ? lerp(-58, -28, windup) : lerp(-50, -26, ext),
          shoulderX: isTurning ? 8 * turn : lerp(3, -14, ext),
          shoulderY: isTurning ? lerp(-95, -60, windup) : lerp(-86, -56, ext),
          headOffsetX: isTurning ? 5 * turn : lerp(2, -8, ext),
          headOffsetY: lerp(-20, -15, ext),
          frontHandTarget: isTurning ? { x: 30 * turn, y: lerp(-84, -40, windup) } : { x: lerp(20, 20, ext), y: lerp(-84, -66, ext) },
          backHandTarget: isTurning ? { x: -28 * turn, y: lerp(-86, -24, windup) } : { x: lerp(4, -36, ext), y: lerp(-70, 0, ext) },
          frontFootTarget: isTurning ? { x: 50 * turn, y: -4 } : { x: lerp(17, 76, ext), y: -4 },
          backFootTarget: { x: isTurning ? -14 * turn : lerp(-14, -4, ext), y: 0 },
          frontElbowBend: 1,
          backElbowBend: 1,
          frontKneeBend: -1,
          backKneeBend: -1,
        };
      }

      case 'spin_low_kick': {
        // A full turn on the toes that ends with the shin in the thigh
        const turn = this.spinTurn();
        const isTurning = windup > 0;
        return {
          hipX: isTurning ? 0 : lerp(0, 18, ext),
          hipY: isTurning ? -58 : lerp(-60, -57, ext),
          shoulderX: isTurning ? 8 * turn : lerp(3, -6, ext),
          shoulderY: isTurning ? -94 : lerp(-97, -93, ext),
          headOffsetX: isTurning ? 5 * turn : lerp(2, -3, ext),
          headOffsetY: -19,
          frontHandTarget: isTurning ? { x: 34 * turn, y: -88 } : { x: lerp(20, -28, ext), y: lerp(-84, -66, ext) },
          backHandTarget: isTurning ? { x: -30 * turn, y: -92 } : { x: lerp(4, 22, ext), y: lerp(-88, -98, ext) },
          frontFootTarget: isTurning ? { x: 20 * turn, y: -windup * 18 } : { x: lerp(17, 78, ext), y: lerp(0, -36, ext) },
          backFootTarget: { x: isTurning ? -15 * turn : lerp(-14, 2, ext), y: 0 },
          frontElbowBend: 1,
          backElbowBend: 1,
          frontKneeBend: -1,
          backKneeBend: -1,
        };
      }

      case 'back_kick': {
        // Turns the back, bends low, and drives the heel out behind like a mule
        const turn = this.spinTurn();
        const isTurning = windup > 0;
        return {
          hipX: isTurning ? 2 : lerp(0, 24, ext),
          hipY: isTurning ? -58 : lerp(-61, -66, ext),
          shoulderX: isTurning ? 8 * turn : lerp(3, -13, ext),
          shoulderY: isTurning ? -94 : lerp(-98, -76, ext),
          headOffsetX: isTurning ? 4 * turn : lerp(2, -18, ext),
          headOffsetY: lerp(-20, -8, ext),
          frontHandTarget: isTurning ? { x: 26 * turn, y: -84 } : { x: lerp(20, -34, ext), y: lerp(-84, -52, ext) },
          backHandTarget: isTurning ? { x: -20 * turn, y: -86 } : { x: lerp(4, -26, ext), y: lerp(-88, -46, ext) },
          frontFootTarget: isTurning
            ? { x: 17 * turn, y: -windup * 34 }
            : { x: lerp(17, 90, ext), y: lerp(0, -80, ext) },
          backFootTarget: { x: isTurning ? -14 * turn : lerp(-14, 4, ext), y: 0 },
          frontElbowBend: 1,
          backElbowBend: 1,
          frontKneeBend: -1,
          backKneeBend: -1,
        };
      }

      case 'hook_kick': {
        // Spins, then the straight leg sweeps past the head and hooks back
        const turn = this.spinTurn();
        const isTurning = windup > 0;
        const hook = clamp((elapsed - spec.startupMs) / spec.activeMs, 0, 1);
        return {
          hipX: isTurning ? 0 : lerp(0, 20, ext),
          hipY: isTurning ? -60 : lerp(-61, -66, ext),
          shoulderX: isTurning ? 6 * turn : lerp(3, -20, ext),
          shoulderY: isTurning ? -96 : lerp(-98, -90, ext),
          headOffsetX: isTurning ? 5 * turn : lerp(2, -12, ext),
          headOffsetY: lerp(-20, -15, ext),
          frontHandTarget: isTurning ? { x: 30 * turn, y: -92 } : { x: lerp(20, 10, ext), y: lerp(-84, -74, ext) },
          backHandTarget: isTurning ? { x: -24 * turn, y: -94 } : { x: lerp(4, -52, ext), y: lerp(-88, -64, ext) },
          frontFootTarget: isTurning
            ? { x: 17 * turn, y: -windup * 40 }
            : { x: lerp(17, lerp(82, 56, hook), ext), y: lerp(0, lerp(-104, -124, hook), ext) },
          backFootTarget: { x: isTurning ? -14 * turn : lerp(-14, 4, ext), y: 0 },
          frontElbowBend: 1,
          backElbowBend: 1,
          frontKneeBend: -1,
          backKneeBend: -1,
        };
      }

      case 'two_hand_push': {
        // Palms gather at the chest, then the whole body drives them forward
        return {
          hipX: lerp(0, 18, ext) - windup * 8,
          hipY: lerp(-60, -54, ext),
          shoulderX: lerp(0, 30, ext) - windup * 10,
          shoulderY: lerp(-97, -90, ext),
          headOffsetX: lerp(2, 4, ext),
          headOffsetY: -19,
          frontHandTarget: { x: lerp(18, 86, ext), y: lerp(-94, -98, ext) },
          backHandTarget: { x: lerp(12, 82, ext), y: lerp(-84, -84, ext) },
          frontFootTarget: { x: lerp(20, 36, ext), y: 0 },
          backFootTarget: { x: lerp(-20, -26, ext), y: 0 },
          frontElbowBend: 1,
          backElbowBend: 1,
          frontKneeBend: -1,
          backKneeBend: -1,
        };
      }

      case 'quick_push': {
        // Side-on, only the front arm moves
        return {
          hipX: lerp(-3, 5, ext),
          hipY: -59,
          shoulderX: lerp(-7, 10, ext),
          shoulderY: -96,
          headOffsetX: lerp(2, -2, ext),
          headOffsetY: -19,
          frontHandTarget: { x: lerp(20 - windup * 8, 68, ext), y: lerp(-78, -94, ext) },
          backHandTarget: { x: lerp(4, -10, ext), y: -76 },
          frontFootTarget: { x: 24, y: 0 },
          backFootTarget: { x: -24, y: 0 },
          frontElbowBend: 1,
          backElbowBend: 1,
          frontKneeBend: -1,
          backKneeBend: -1,
        };
      }

      case 'shoulder_push': {
        // The palm hooks round their shoulder and past, turning them with it
        const past = clamp((elapsed - spec.startupMs) / (spec.activeMs + recoveryMs * 0.4), 0, 1);
        return {
          hipX: lerp(-2, 12, ext),
          hipY: -59,
          shoulderX: lerp(-4 - windup * 6, 20, ext),
          shoulderY: -97,
          headOffsetX: 2,
          headOffsetY: -19,
          frontHandTarget: { x: lerp(18, 26, ext), y: lerp(-84, -76, ext) },
          backHandTarget: {
            x: lerp(4 - windup * 20, lerp(74, 52, past), ext),
            y: lerp(-92 - windup * 26, lerp(-122, -88, past), ext),
          },
          frontFootTarget: { x: lerp(22, 28, ext), y: 0 },
          backFootTarget: { x: lerp(-22, -14, ext), y: 0 },
          frontElbowBend: 1,
          backElbowBend: 1,
          frontKneeBend: -1,
          backKneeBend: -1,
        };
      }

      case 'arm_pull': {
        // Both hands take the arm, then drag it back past the hip while stepping away
        const drag = clamp((elapsed - spec.startupMs - 15) / 120, 0, 1);
        const reach = elapsed < spec.startupMs ? windup : 1 - drag;
        const settle = clamp((elapsed - spec.startupMs - spec.activeMs) / recoveryMs, 0, 1);
        const pull = drag * (1 - settle);
        return {
          hipX: reach * 8 - pull * 14,
          hipY: -60 + pull * 9,
          shoulderX: reach * 24 - pull * 24,
          shoulderY: -97 + pull * 8,
          headOffsetX: 3,
          headOffsetY: -19,
          frontHandTarget: { x: lerp(20, 76, reach) - pull * 18, y: lerp(-76, -106, reach) },
          backHandTarget: { x: lerp(6, 68, reach) - pull * 34, y: lerp(-80, -96, reach) },
          frontFootTarget: { x: 22 + pull * 6, y: 0 },
          backFootTarget: { x: -22 - pull * 14, y: 0 },
          frontElbowBend: 1,
          backElbowBend: 1,
          frontKneeBend: -1,
          backKneeBend: -1,
        };
      }

      case 'body_punch': {
        // A long, low stance with the other fist pulled back to the hip
        return {
          hipX: lerp(-2, 14, ext) - windup * 5,
          hipY: lerp(-58, -48, Math.max(ext, windup * 0.5)),
          shoulderX: lerp(-4, 24, ext) - windup * 6,
          shoulderY: lerp(-95, -84, Math.max(ext, windup * 0.5)),
          headOffsetX: 3,
          headOffsetY: -19,
          frontHandTarget: { x: lerp(24, 2, ext), y: lerp(-80, -58, ext) },
          backHandTarget: { x: lerp(-6 - windup * 8, 84, ext), y: lerp(-64, -78, ext) },
          frontFootTarget: { x: lerp(24, 42, ext), y: 0 },
          backFootTarget: { x: lerp(-24, -30, ext), y: 0 },
          frontElbowBend: 1,
          backElbowBend: 1,
          frontKneeBend: -1,
          backKneeBend: -1,
        };
      }
    }
  }
}

/** Where each shin kick meets the opponent, and where the shoulders go to balance it. */
const SHIN_KICK_POSES = {
  shin_high: { foot: { x: 76, y: -122 }, hipY: -67, leanX: -14 },
  shin_body: { foot: { x: 84, y: -88 }, hipY: -65, leanX: -8 },
  shin_low: { foot: { x: 84, y: -38 }, hipY: -58, leanX: 2 },
} as const;

/** Where each quick kick lands, and how far the body leans away from it. */
const QUICK_KICK_POSES = {
  cut_kick: { foot: { x: 86, y: -36 }, hipY: -58, shoulderX: -12, shoulderY: -91 },
  quick_kick: { foot: { x: 84, y: -84 }, hipY: -62, shoulderX: -14, shoulderY: -94 },
  quick_high_kick: { foot: { x: 68, y: -124 }, hipY: -65, shoulderX: -24, shoulderY: -90 },
} as const;

function rotatePoint(pt: Vec2, pivot: Vec2, angleRad: number): Vec2 {
  const cos = Math.cos(angleRad);
  const sin = Math.sin(angleRad);
  const dx = pt.x - pivot.x;
  const dy = pt.y - pivot.y;
  return {
    x: pivot.x + dx * cos - dy * sin,
    y: pivot.y + dx * sin + dy * cos,
  };
}

function solveTwoBoneIK(
  origin: Vec2,
  target: Vec2,
  len1: number,
  len2: number,
  bendSign: 1 | -1,
): { joint: Vec2; end: Vec2 } {
  let dx = target.x - origin.x;
  let dy = target.y - origin.y;
  let dist = Math.hypot(dx, dy);

  if (dist < 0.001) {
    dx = 0;
    dy = 1;
    dist = 0.001;
  }

  const maxReach = (len1 + len2) * 0.996;
  const minReach = Math.abs(len1 - len2) + 1.5;

  let endX = target.x;
  let endY = target.y;
  if (dist > maxReach) {
    const scale = maxReach / dist;
    dx *= scale;
    dy *= scale;
    endX = origin.x + dx;
    endY = origin.y + dy;
    dist = maxReach;
  }

  const effectiveDist = Math.max(minReach, dist);
  const ux = dx / dist;
  const uy = dy / dist;
  const px = -uy * bendSign;
  const py = ux * bendSign;

  const cosA = clamp(
    (len1 * len1 + effectiveDist * effectiveDist - len2 * len2) / (2 * len1 * effectiveDist),
    -1,
    1,
  );
  const sinA = Math.sqrt(Math.max(0, 1 - cosA * cosA));

  const jointX = origin.x + (ux * cosA + px * sinA) * len1;
  const jointY = origin.y + (uy * cosA + py * sinA) * len1;

  return {
    joint: { x: jointX, y: jointY },
    end: { x: endX, y: endY },
  };
}

/** The pose a share of the way from one to the other. */
function blendJoints(from: SkeletonJoints, to: SkeletonJoints, share: number): SkeletonJoints {
  const mix = (a: Vec2, b: Vec2): Vec2 => ({ x: lerp(a.x, b.x, share), y: lerp(a.y, b.y, share) });
  return {
    head: mix(from.head, to.head),
    neck: mix(from.neck, to.neck),
    shoulder: mix(from.shoulder, to.shoulder),
    hip: mix(from.hip, to.hip),
    backElbow: mix(from.backElbow, to.backElbow),
    backHand: mix(from.backHand, to.backHand),
    frontElbow: mix(from.frontElbow, to.frontElbow),
    frontHand: mix(from.frontHand, to.frontHand),
    backKnee: mix(from.backKnee, to.backKnee),
    backFoot: mix(from.backFoot, to.backFoot),
    frontKnee: mix(from.frontKnee, to.frontKnee),
    frontFoot: mix(from.frontFoot, to.frontFoot),
  };
}

function offsetJoints(joints: SkeletonJoints, dx: number, dy: number): SkeletonJoints {
  const shift = (v: Vec2): Vec2 => ({ x: v.x + dx, y: v.y + dy });
  return {
    head: shift(joints.head),
    neck: shift(joints.neck),
    shoulder: shift(joints.shoulder),
    hip: shift(joints.hip),
    backElbow: shift(joints.backElbow),
    backHand: shift(joints.backHand),
    frontElbow: shift(joints.frontElbow),
    frontHand: shift(joints.frontHand),
    backKnee: shift(joints.backKnee),
    backFoot: shift(joints.backFoot),
    frontKnee: shift(joints.frontKnee),
    frontFoot: shift(joints.frontFoot),
  };
}

function mirrorAngle(angle: number, facing: 1 | -1): number {
  return facing === 1 ? angle : Math.PI - angle;
}
