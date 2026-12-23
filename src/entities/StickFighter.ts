import type Phaser from 'phaser';
import type {
  ActiveHobbles,
  AimZone,
  AttackBox,
  AttackKind,
  AvatarAppearance,
  CombatPath,
  FighterAction,
  GrappleMove,
  HobbleKind,
  HurtBox,
  InputState,
  RightStickSector,
  SkillStats,
  StageConfig,
} from '../types';
import {
  MAX_COMBAT_POINTS,
  SPECIAL_COST,
  BLOCK_DAMAGE_TAKEN,
  HURT_LIMB_DAMAGE,
  PERFECT_BLOCK,
  BASE_MAX_HP,
  GRAPPLE_MOVES,
  STAT_EFFECTS,
  defaultAppearance,
  emptyStats,
} from '../data/gameDesign';
import { SketchGraphics } from '../rendering/SketchGraphics';

export interface FighterOptions {
  id: string;
  name: string;
  inkColor: number;
  accentColor: number;
  startX: number;
  facing: 1 | -1;
  maxHp?: number;
  appearance?: Partial<AvatarAppearance>;
  combatPath?: CombatPath;
  stats?: SkillStats;
  /** Lets well-timed manual blocks count as perfect. Off for the AI, whose timing would be unfair. */
  canPerfectBlock?: boolean;
}

export interface HitResult {
  landed: boolean;
  blocked: boolean;
  autoBlocked: boolean;
  perfectBlock?: boolean;
  stunned: boolean;
  hobbleApplied: HobbleKind | null;
  damageDealt: number;
}

/** A strike or grapple move arriving at a fighter. */
export type IncomingHit = Omit<AttackBox, 'kind'> & { kind: AttackKind | GrappleMove };

interface Vec2 {
  x: number;
  y: number;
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

interface AttackSpec {
  kind: AttackKind;
  aimZone: AimZone;
  startupMs: number;
  activeMs: number;
  recoveryMs: number;
  damage: number;
  knockbackX: number;
  knockbackY: number;
  hitstunMs: number;
  startOffset: number;
  reach: number;
  boxTopOffset: number;
  boxHeight: number;
  lungeVx: number;
  staminaCost: number;
  lowProfile: boolean;
  hobble?: HobbleKind;
  stunDamage: number;
}

interface ActiveAttackState {
  kind: AttackKind;
  elapsedMs: number;
  connected: boolean;
  pulseIndex: number;
}

/** How long a remembered attack press stays valid once the fighter is free to move. */
const INPUT_BUFFER_MS = 250;

const COMBO_RESET_MS = 1900;
const WALK_SPEED = 340;
const AIR_ACCEL = 1950;
const MAX_AIR_SPEED = 365;
const JUMP_VY = -660;
const JUMP_FORWARD_VX = 365;
const GRAVITY = 1750;
const GROUND_FRICTION = 2400;
const HITSTUN_AIR_DRAG = 260;

const DODGE_SPEED = 480;
const DODGE_DURATION_MS = 245;
const DODGE_IFRAMES_MS = 220;
const DODGE_STAMINA_COST = 20;
const GHOST_MAX_AGE_MS = 220;

const BACKFLIP_VY = -600;
const BACKFLIP_VX = 355;
const BACKFLIP_DURATION_MS = 460;
const BACKFLIP_IFRAMES_MS = 270;
const BACKFLIP_CANCEL_AFTER_MS = 160;

const ROLL_SPEED = 455;
const ROLL_DURATION_MS = 290;
const ROLL_IFRAMES_MS = 245;
const ROLL_STAMINA_COST = 14;

const SPECIAL_RUSH_SPEED = 420;
const SPECIAL_PULSE_2_START_MS = 195;
const SPECIAL_PULSE_3_START_MS = 315;
const FRUSTRATED_DURATION_MS = 680;
const STUNNED_DURATION_MS = 1100;
const STUN_DECAY_PER_SEC = 18;

const LIMP_DURATION_MS = 4200;
const ARM_HURT_DURATION_MS = 3600;
const SLOW_REACT_DURATION_MS = 3600;

const STANDING_HEIGHT = 136;
const CROUCH_HEIGHT = 76;
const HURTBOX_HALF_WIDTH = 22;
const CROUCH_HURTBOX_HALF_WIDTH = 24;
const HEAD_RADIUS = 14;

const UPPER_ARM_LEN = 29;
const FOREARM_LEN = 29;
const THIGH_LEN = 33;
const SHIN_LEN = 33;

const ATTACK_SPECS: Record<AttackKind, AttackSpec> = {
  jab: {
    kind: 'jab',
    aimZone: 'mid',
    startupMs: 52,
    activeMs: 75,
    recoveryMs: 115,
    damage: 6,
    knockbackX: 170,
    knockbackY: 0,
    hitstunMs: 220,
    startOffset: -6,
    reach: 74,
    boxTopOffset: 114,
    boxHeight: 50,
    lungeVx: 75,
    staminaCost: 4,
    lowProfile: false,
    stunDamage: 18,
  },
  cross: {
    kind: 'cross',
    aimZone: 'mid',
    startupMs: 72,
    activeMs: 90,
    recoveryMs: 162,
    damage: 9,
    knockbackX: 285,
    knockbackY: -55,
    hitstunMs: 295,
    startOffset: -6,
    reach: 84,
    boxTopOffset: 116,
    boxHeight: 52,
    lungeVx: 150,
    staminaCost: 6,
    lowProfile: false,
    stunDamage: 24,
  },
  hook: {
    kind: 'hook',
    aimZone: 'high',
    startupMs: 74,
    activeMs: 88,
    recoveryMs: 165,
    damage: 10,
    knockbackX: 295,
    knockbackY: -65,
    hitstunMs: 310,
    startOffset: -6,
    reach: 74,
    boxTopOffset: 128,
    boxHeight: 48,
    lungeVx: 125,
    staminaCost: 7,
    lowProfile: false,
    stunDamage: 27,
  },
  elbow: {
    kind: 'elbow',
    aimZone: 'mid',
    startupMs: 45,
    activeMs: 70,
    recoveryMs: 112,
    damage: 8,
    knockbackX: 195,
    knockbackY: 0,
    hitstunMs: 255,
    startOffset: -6,
    reach: 56,
    boxTopOffset: 116,
    boxHeight: 48,
    lungeVx: 110,
    staminaCost: 5,
    lowProfile: false,
    stunDamage: 24,
  },
  uppercut: {
    kind: 'uppercut',
    aimZone: 'high',
    startupMs: 78,
    activeMs: 95,
    recoveryMs: 205,
    damage: 12,
    knockbackX: 180,
    knockbackY: -450,
    hitstunMs: 430,
    startOffset: -8,
    reach: 70,
    boxTopOffset: 146,
    boxHeight: 60,
    lungeVx: 115,
    staminaCost: 9,
    lowProfile: false,
    hobble: 'arm_hurt',
    stunDamage: 34,
  },
  body_shot: {
    kind: 'body_shot',
    aimZone: 'mid',
    startupMs: 64,
    activeMs: 82,
    recoveryMs: 135,
    damage: 8,
    knockbackX: 215,
    knockbackY: -25,
    hitstunMs: 275,
    startOffset: -6,
    reach: 70,
    boxTopOffset: 90,
    boxHeight: 46,
    lungeVx: 115,
    staminaCost: 6,
    lowProfile: true,
    stunDamage: 25,
  },
  low_punch: {
    kind: 'low_punch',
    aimZone: 'low',
    startupMs: 56,
    activeMs: 78,
    recoveryMs: 125,
    damage: 7,
    knockbackX: 185,
    knockbackY: 0,
    hitstunMs: 245,
    startOffset: -6,
    reach: 68,
    boxTopOffset: 64,
    boxHeight: 44,
    lungeVx: 90,
    staminaCost: 5,
    lowProfile: true,
    stunDamage: 20,
  },
  air_punch: {
    kind: 'air_punch',
    aimZone: 'mid',
    startupMs: 50,
    activeMs: 165,
    recoveryMs: 115,
    damage: 9,
    knockbackX: 265,
    knockbackY: -85,
    hitstunMs: 300,
    startOffset: -8,
    reach: 78,
    boxTopOffset: 98,
    boxHeight: 54,
    lungeVx: 0,
    staminaCost: 5,
    lowProfile: false,
    stunDamage: 24,
  },
  front_kick: {
    kind: 'front_kick',
    aimZone: 'mid',
    startupMs: 82,
    activeMs: 95,
    recoveryMs: 170,
    damage: 10,
    knockbackX: 375,
    knockbackY: -65,
    hitstunMs: 305,
    startOffset: -4,
    reach: 94,
    boxTopOffset: 104,
    boxHeight: 48,
    lungeVx: 95,
    staminaCost: 7,
    lowProfile: false,
    stunDamage: 25,
  },
  high_kick: {
    kind: 'high_kick',
    aimZone: 'high',
    startupMs: 88,
    activeMs: 95,
    recoveryMs: 190,
    damage: 12,
    knockbackX: 395,
    knockbackY: -155,
    hitstunMs: 355,
    startOffset: -4,
    reach: 90,
    boxTopOffset: 138,
    boxHeight: 50,
    lungeVx: 105,
    staminaCost: 8,
    lowProfile: false,
    hobble: 'arm_hurt',
    stunDamage: 30,
  },
  higher_kick: {
    kind: 'higher_kick',
    aimZone: 'high',
    startupMs: 102,
    activeMs: 110,
    recoveryMs: 215,
    damage: 14,
    knockbackX: 340,
    knockbackY: -260,
    hitstunMs: 395,
    startOffset: -6,
    reach: 92,
    boxTopOffset: 152,
    boxHeight: 74,
    lungeVx: 110,
    staminaCost: 9,
    lowProfile: false,
    hobble: 'arm_hurt',
    stunDamage: 36,
  },
  lower_kick: {
    kind: 'lower_kick',
    aimZone: 'mid',
    startupMs: 70,
    activeMs: 88,
    recoveryMs: 142,
    damage: 9,
    knockbackX: 280,
    knockbackY: -40,
    hitstunMs: 280,
    startOffset: -4,
    reach: 86,
    boxTopOffset: 88,
    boxHeight: 46,
    lungeVx: 90,
    staminaCost: 6,
    lowProfile: false,
    stunDamage: 23,
  },
  leg_kick: {
    kind: 'leg_kick',
    aimZone: 'low',
    startupMs: 64,
    activeMs: 84,
    recoveryMs: 136,
    damage: 8,
    knockbackX: 215,
    knockbackY: 0,
    hitstunMs: 265,
    startOffset: -4,
    reach: 82,
    boxTopOffset: 56,
    boxHeight: 46,
    lungeVx: 85,
    staminaCost: 6,
    lowProfile: false,
    hobble: 'limp',
    stunDamage: 22,
  },
  low_sweep: {
    kind: 'low_sweep',
    aimZone: 'low',
    startupMs: 88,
    activeMs: 100,
    recoveryMs: 205,
    damage: 10,
    knockbackX: 155,
    knockbackY: -240,
    hitstunMs: 500,
    startOffset: -6,
    reach: 90,
    boxTopOffset: 40,
    boxHeight: 38,
    lungeVx: 125,
    staminaCost: 8,
    lowProfile: true,
    hobble: 'limp',
    stunDamage: 24,
  },
  stomp: {
    kind: 'stomp',
    aimZone: 'low',
    startupMs: 54,
    activeMs: 80,
    recoveryMs: 128,
    damage: 9,
    knockbackX: 160,
    knockbackY: 0,
    hitstunMs: 285,
    startOffset: -6,
    reach: 62,
    boxTopOffset: 48,
    boxHeight: 46,
    lungeVx: 75,
    staminaCost: 6,
    lowProfile: false,
    stunDamage: 30,
  },
  air_kick: {
    kind: 'air_kick',
    aimZone: 'mid',
    startupMs: 58,
    activeMs: 170,
    recoveryMs: 125,
    damage: 12,
    knockbackX: 350,
    knockbackY: -135,
    hitstunMs: 335,
    startOffset: -10,
    reach: 90,
    boxTopOffset: 90,
    boxHeight: 52,
    lungeVx: 0,
    staminaCost: 7,
    lowProfile: false,
    stunDamage: 28,
  },
  slide_attack: {
    kind: 'slide_attack',
    aimZone: 'low',
    startupMs: 65,
    activeMs: 260,
    recoveryMs: 185,
    damage: 10,
    knockbackX: 210,
    knockbackY: -210,
    hitstunMs: 470,
    startOffset: -4,
    reach: 88,
    boxTopOffset: 44,
    boxHeight: 40,
    lungeVx: 470,
    staminaCost: 9,
    lowProfile: true,
    hobble: 'limp',
    stunDamage: 26,
  },
  special_rush: {
    kind: 'special_rush',
    aimZone: 'mid',
    startupMs: 75,
    activeMs: 385,
    recoveryMs: 160,
    damage: 14,
    knockbackX: 465,
    knockbackY: -220,
    hitstunMs: 450,
    startOffset: -8,
    reach: 96,
    boxTopOffset: 120,
    boxHeight: 62,
    lungeVx: SPECIAL_RUSH_SPEED,
    staminaCost: 0,
    lowProfile: false,
    hobble: 'slow_react',
    stunDamage: 45,
  },
  cyber_shot: {
    kind: 'cyber_shot',
    aimZone: 'mid',
    startupMs: 65,
    activeMs: 130,
    recoveryMs: 155,
    damage: 18,
    knockbackX: 340,
    knockbackY: -95,
    hitstunMs: 330,
    startOffset: 16,
    reach: 256,
    boxTopOffset: 114,
    boxHeight: 38,
    lungeVx: -65,
    staminaCost: 0,
    lowProfile: false,
    stunDamage: 26,
  },
};

export class StickFighter {
  public readonly id: string;
  public readonly name: string;
  public inkColor: number;
  public accentColor: number;

  public x: number;
  public y: number;
  public vx: number;
  public vy: number;
  public facing: 1 | -1;

  public hp: number;
  public maxHp: number;
  public stamina: number;
  public maxStamina: number;

  public comboCount: number;
  public xp: number;
  public skillLevel: number;

  public combatPoints: number;
  public storedSpecials: number;
  public combatPath: CombatPath;
  public stats: SkillStats;
  public supportY: number | null;
  public hobbles: ActiveHobbles;
  public stunMeter: number;
  public armedCyberShots: number;

  public action: FighterAction;
  public isGrounded: boolean;

  private readonly scene: Phaser.Scene;
  private readonly stageConfig: StageConfig;
  private readonly graphics: Phaser.GameObjects.Graphics;
  private readonly fighterSeedOffset: number;
  private readonly baseMaxHp: number;

  private appearance: AvatarAppearance;
  private speedBoostMs = 0;

  private currentTimeMs = 0;
  private walkPhase = 0;
  private isCrouching = false;
  private wasCrouching = false;
  private isBlocking = false;
  private airAttackUsed = false;

  private stateTimerMs = 0;
  private dodgeDir: 1 | -1 = 1;
  private dodgeInvulnMs = 0;
  private ghostSampleTimerMs = 0;
  private readonly dodgeGhosts: GhostSnapshot[] = [];

  private currentAttack: ActiveAttackState | null = null;
  private jabChainWindowMs = 0;
  private crouchRiseTimerMs = 0;

  private hitFlashMs = 0;
  private blockFlashMs = 0;
  private blockStunMs = 0;
  private pendingGrappleTaps = 0;
  private grabImmuneMs = 0;
  private grapplePose: { move: GrappleMove | null; windup: number; recovery: number } = {
    move: null,
    windup: 0,
    recovery: 0,
  };
  private readonly canPerfectBlock: boolean;
  private perfectBlockMs = 0;
  private perfectBlockRetryMs = 0;
  private bufferedInput: InputState | null = null;
  private bufferedInputMs = 0;
  private staminaRegenDelayMs = 0;
  private comboResetTimerMs = 0;

  private lastRenderedX = Number.NaN;
  private lastRenderedY = Number.NaN;
  private isDestroyed = false;

  constructor(scene: Phaser.Scene, stageConfig: StageConfig, options: FighterOptions) {
    this.scene = scene;
    this.stageConfig = stageConfig;

    this.id = options.id;
    this.name = options.name;
    this.canPerfectBlock = options.canPerfectBlock ?? false;

    const baseApp = defaultAppearance();
    this.appearance = {
      ...baseApp,
      inkColor: options.inkColor,
      accentColor: options.accentColor,
      ...options.appearance,
    };
    this.inkColor = this.appearance.inkColor;
    this.accentColor = this.appearance.accentColor;

    this.x = options.startX;
    this.y = stageConfig.groundY;
    this.vx = 0;
    this.vy = 0;
    this.facing = options.facing;

    this.baseMaxHp = options.maxHp ?? BASE_MAX_HP;
    this.combatPoints = 0;
    this.storedSpecials = 0;
    this.combatPath = options.combatPath ?? 'unchosen';
    this.stats = options.stats ? { ...options.stats } : emptyStats();
    this.supportY = null;
    this.hobbles = { limpMs: 0, armHurtMs: 0, slowReactMs: 0 };
    this.stunMeter = 0;
    this.armedCyberShots = 0;

    this.maxHp = this.baseMaxHp + this.stats.endurance * STAT_EFFECTS.endurance.maxHpPerPt;
    this.hp = this.maxHp;
    this.maxStamina = 100;
    this.stamina = this.maxStamina;

    this.comboCount = 0;
    this.xp = 0;
    this.skillLevel = 1;

    this.action = 'idle';
    this.isGrounded = true;

    let hash = 17;
    for (let i = 0; i < options.id.length; i++) {
      hash = (hash * 31 + options.id.charCodeAt(i)) & 0x7fffffff;
    }
    this.fighterSeedOffset = (hash % 997) * 0.13;

    this.graphics = scene.add.graphics();
    this.graphics.setDepth(20);

    this.scene.events.on('prerender', this.handlePreRender, this);
    this.render();
  }

  public setAppearance(patch: Partial<AvatarAppearance>): void {
    this.appearance = {
      ...this.appearance,
      ...patch,
    };
    this.inkColor = this.appearance.inkColor;
    this.accentColor = this.appearance.accentColor;
    this.render();
  }

  public getAppearance(): AvatarAppearance {
    return { ...this.appearance };
  }

  public setCombatPath(path: CombatPath): void {
    this.combatPath = path;
    if (path !== 'cyber') {
      this.armedCyberShots = 0;
    }
    this.render();
  }

  public addCombatPoints(delta: number): void {
    this.combatPoints = clamp(Math.round(this.combatPoints + delta), 0, MAX_COMBAT_POINTS);
  }

  public applySkillStats(stats: SkillStats): void {
    this.stats = {
      speed: stats.speed,
      strength: stats.strength,
      endurance: stats.endurance,
      intuition: stats.intuition,
    };
    const prevMaxHp = Math.max(1, this.maxHp);
    const nextMaxHp =
      this.baseMaxHp + this.stats.endurance * STAT_EFFECTS.endurance.maxHpPerPt;
    const hpRatio = clamp(this.hp / prevMaxHp, 0, 1);
    this.maxHp = nextMaxHp;
    this.hp =
      this.hp <= 0 ? 0 : clamp(Math.round(hpRatio * nextMaxHp), 1, nextMaxHp);
  }

  /**
   * Remembers the latest attack press so it plays as soon as the current move allows it.
   * Also called by the scene during hitstop, when update() is paused.
   */
  public rememberAttackInput(input: InputState): void {
    if (!hasAttackIntent(input)) {
      return;
    }
    const earlierTaps = this.bufferedInput?.grappleTaps ?? 0;
    const taps = input.grappleTaps ?? 0;
    this.bufferedInput = { ...input, grappleTaps: taps > 0 ? earlierTaps + taps : 0 };
    this.bufferedInputMs = INPUT_BUFFER_MS;
  }

  public canUseSpecial(): boolean {
    return (
      this.combatPoints >= SPECIAL_COST ||
      this.storedSpecials > 0 ||
      this.armedCyberShots > 0
    );
  }

  public applySpeedBoost(durationMs: number): void {
    this.speedBoostMs = Math.max(this.speedBoostMs, Math.max(0, durationMs));
    this.render();
  }

  public getSpeedBoostMs(): number {
    return this.speedBoostMs;
  }

  public tryPickupWeapon(kind: 'cyber_gun'): 'equipped' | 'frustrated' {
    if (kind === 'cyber_gun' && this.combatPath === 'cyber') {
      this.armedCyberShots += 2;
      this.render();
      return 'equipped';
    }

    if (this.action !== 'ko') {
      this.action = 'frustrated';
      this.currentAttack = null;
      this.isBlocking = false;
      this.isCrouching = false;
      this.dodgeInvulnMs = 0;
      this.stateTimerMs = FRUSTRATED_DURATION_MS;
      this.vx *= 0.25;
      this.render();
    }
    return 'frustrated';
  }

  public getActiveHobbleLabels(): string[] {
    const labels: string[] = [];
    if (this.hobbles.limpMs > 0) {
      labels.push('LIMP');
    }
    if (this.hobbles.armHurtMs > 0) {
      labels.push('ARM NUMB');
    }
    if (this.hobbles.slowReactMs > 0) {
      labels.push('SLOW');
    }
    if (this.action === 'stunned') {
      labels.push('STUN');
    }
    return labels;
  }

  public clearRoundTransientState(): void {
    this.hobbles.limpMs = 0;
    this.hobbles.armHurtMs = 0;
    this.hobbles.slowReactMs = 0;
    this.stunMeter = 0;
    this.armedCyberShots = 0;
    this.speedBoostMs = 0;
    this.supportY = null;
  }

  public update(dtSec: number, timeMs: number, input: InputState, opponentX: number): void {
    if (this.isDestroyed) {
      return;
    }

    const dt = Math.max(0, Math.min(dtSec, 0.06));
    const dtMs = dt * 1000;
    this.currentTimeMs = timeMs;

    this.tickTimers(dtMs);

    // Dynamic 2D platform edge walk-off check
    const floorY = this.getEffectiveFloorY();
    if (this.isGrounded && this.y < floorY - 2) {
      this.isGrounded = false;
      this.isCrouching = false;
      this.isBlocking = false;
      if (
        this.action === 'idle' ||
        this.action === 'walk' ||
        this.action === 'crouch' ||
        this.action === 'block'
      ) {
        this.action = 'fall';
      }
    }

    const wantsCrouch =
      this.isGrounded && (input.crouchHeld || (input.aimY > 0.5 && Math.abs(input.moveX) < 0.22));
    if (this.wasCrouching && !wantsCrouch) {
      this.crouchRiseTimerMs = 185;
    }
    this.wasCrouching = wantsCrouch;

    // The grapple system moves and times both fighters until it lets go
    if (this.action === 'grapple' || this.action === 'grabbed') {
      this.clearBufferedInput();
      this.pendingGrappleTaps += input.grappleTaps ?? 0;
      this.render();
      return;
    }

    if (
      this.action === 'ko' ||
      this.action === 'victory' ||
      this.action === 'stunned' ||
      this.action === 'frustrated' ||
      this.action === 'hitstun' ||
      this.action === 'knockdown'
    ) {
      this.clearBufferedInput();
    } else {
      input = this.resolveBufferedInput(input);
    }

    if (this.action === 'ko') {
      this.updateKoPhysics(dt);
      this.render();
      return;
    }

    if (this.action === 'victory') {
      this.updateVictoryPhysics(dt, opponentX);
      this.render();
      return;
    }

    if (this.action === 'stunned') {
      this.updateDizzyStunState(dt, dtMs);
      this.render();
      return;
    }

    if (this.action === 'frustrated') {
      this.updateFrustratedState(dt, dtMs);
      this.render();
      return;
    }

    if (this.action === 'hitstun' || this.action === 'knockdown') {
      this.updateStunState(dt, dtMs);
      this.render();
      return;
    }

    if (this.action === 'dodge') {
      this.updateDodgeState(dt, dtMs);
      this.render();
      return;
    }

    if (this.action === 'roll') {
      this.updateRollState(dt, dtMs);
      this.render();
      return;
    }

    if (this.action === 'backflip') {
      this.updateBackflipState(dt, dtMs, input);
      this.render();
      return;
    }

    if (this.action === 'special') {
      this.updateSpecialState(dt, dtMs);
      this.render();
      return;
    }

    if (this.action === 'attack') {
      this.updateAttackState(dt, dtMs, input);
      this.render();
      return;
    }

    if (this.blockStunMs > 0) {
      this.action = 'block';
      this.isBlocking = true;
      this.applyGroundFriction(dt, GROUND_FRICTION * 1.15);
      this.integratePhysics(dt);
      this.render();
      return;
    }

    // Auto-face opponent whenever grounded and in neutral/movement/crouch/block states
    if (this.isGrounded && Math.abs(opponentX - this.x) > 3) {
      this.facing = opponentX >= this.x ? 1 : -1;
    }

    this.pendingGrappleTaps += input.grappleTaps ?? 0;

    // 1. Special Move (Cyber Gun energy beam or Haymaker Rush)
    if (this.isGrounded && input.specialJustPressed && this.canUseSpecial()) {
      this.startSpecial();
      this.integratePhysics(dt);
      this.render();
      return;
    }

    // 2. Left-Stick Down-Diagonal Acrobatics (Down-Back Roll & Down-Forward Low Slide)
    if (this.isGrounded && input.downDiagonalJustPressed) {
      const relMove = input.moveX * this.facing;
      if (relMove < -0.32) {
        this.startRoll();
        this.integratePhysics(dt);
        this.render();
        return;
      }
      if (relMove > 0.32) {
        this.startAttack('slide_attack');
        this.integratePhysics(dt);
        this.render();
        return;
      }
    }

    // 3. Evasive dodge / weave
    if (this.isGrounded && input.dodgeJustPressed && this.stamina >= DODGE_STAMINA_COST) {
      this.startDodge(input);
      this.integratePhysics(dt);
      this.render();
      return;
    }

    // 4. Full Right-Stick 13-Sector & Keyboard Street-Fighting Attacks
    const triggeredAttack = this.selectTriggeredAttack(input);
    if (triggeredAttack !== null) {
      this.startAttack(triggeredAttack);
      this.integratePhysics(dt);
      this.render();
      return;
    }

    // 5. Directional Jump Launch (Jump Forward, Backflip, or Neutral Jump)
    if (this.isGrounded && input.jumpJustPressed) {
      const relMove = input.moveX * this.facing;
      if (relMove < -0.32) {
        this.startBackflip();
        this.integratePhysics(dt);
        this.render();
        return;
      }

      this.vy = this.getEffectiveJumpVy();
      this.isGrounded = false;
      this.airAttackUsed = false;
      this.isCrouching = false;
      this.isBlocking = false;
      if (relMove > 0.32) {
        this.vx = this.facing * JUMP_FORWARD_VX;
      } else if (Math.abs(input.moveX) > 0.12) {
        this.vx = clamp(input.moveX, -1, 1) * this.getEffectiveWalkSpeed() * 0.96;
      }
      this.action = 'jump';
      this.integratePhysics(dt);
      this.render();
      return;
    }

    // 6. Tight cross-arm block (standing or crouching)
    if (this.isGrounded && input.blockHeld && this.stamina >= 4) {
      if (this.action !== 'block') {
        this.perfectBlockMs =
          this.canPerfectBlock && this.perfectBlockRetryMs <= 0 ? PERFECT_BLOCK.windowMs : 0;
        this.perfectBlockRetryMs = PERFECT_BLOCK.retryMs;
      }
      this.isBlocking = true;
      this.isCrouching = input.crouchHeld || input.aimY > 0.5;
      this.action = 'block';
      this.applyGroundFriction(dt, GROUND_FRICTION);
      this.regenerateStamina(dt, 11);
      this.integratePhysics(dt);
      this.render();
      return;
    }

    this.isBlocking = false;

    // 7. Grounded crouch / walk / idle vs airborne drift
    if (this.isGrounded) {
      const moveMag = Math.abs(input.moveX);
      const isWalking = moveMag > 0.14 && !input.crouchHeld;
      const shouldCrouch = input.crouchHeld || (!isWalking && input.aimY > 0.5);

      if (shouldCrouch) {
        this.isCrouching = true;
        this.action = 'crouch';
        this.applyGroundFriction(dt, GROUND_FRICTION * 1.15);
      } else if (isWalking) {
        this.isCrouching = false;
        this.action = 'walk';
        const clampedMove = clamp(input.moveX, -1, 1);
        const walkSpeed = this.getEffectiveWalkSpeed();
        this.vx = clampedMove * walkSpeed;
        const cadenceRate = this.hobbles.limpMs > 0 ? 8.1 : 10.2;
        this.walkPhase += dt * Math.abs(clampedMove) * cadenceRate;
      } else {
        this.isCrouching = false;
        this.action = 'idle';
        this.applyGroundFriction(dt, GROUND_FRICTION);
      }
      this.regenerateStamina(dt, 28);
    } else {
      this.isCrouching = false;
      if (Math.abs(input.moveX) > 0.1) {
        const airSpeedScale = 1 + this.stats.speed * STAT_EFFECTS.speed.moveMultPerPt * 0.6;
        const targetVx = clamp(input.moveX, -1, 1) * MAX_AIR_SPEED * airSpeedScale;
        this.vx = moveToward(this.vx, targetVx, AIR_ACCEL * dt);
      }
      this.action = this.vy < 0 ? 'jump' : 'fall';
      this.regenerateStamina(dt, 20);
    }

    this.integratePhysics(dt);
    this.render();
  }

  public getActiveAttackBox(): AttackBox | null {
    if (
      (this.action !== 'attack' && this.action !== 'special') ||
      this.currentAttack === null
    ) {
      return null;
    }

    const kind = this.currentAttack.kind;
    const spec = ATTACK_SPECS[kind];
    const elapsed = this.currentAttack.elapsedMs;
    if (elapsed < spec.startupMs || elapsed >= spec.startupMs + spec.activeMs) {
      return null;
    }

    let baseDamage = spec.damage;
    let knockbackX = spec.knockbackX;
    let knockbackY = spec.knockbackY;
    let hitstunMs = spec.hitstunMs;
    let reach = spec.reach;
    let hobble: HobbleKind | undefined = spec.hobble;
    let stunDamage = spec.stunDamage;

    if (kind === 'special_rush') {
      const pulse = this.currentAttack.pulseIndex;
      if (pulse === 0) {
        baseDamage = 9;
        knockbackX = 155;
        knockbackY = 0;
        hitstunMs = 240;
        reach = 86;
        hobble = undefined;
        stunDamage = 14;
      } else if (pulse === 1) {
        baseDamage = 9;
        knockbackX = 165;
        knockbackY = 0;
        hitstunMs = 250;
        reach = 92;
        hobble = undefined;
        stunDamage = 16;
      } else {
        baseDamage = 14;
        knockbackX = 465;
        knockbackY = -220;
        hitstunMs = 450;
        reach = 102;
        hobble = 'slow_react';
        stunDamage = 45;
      }
    }

    const scaledDamage = this.computeOutgoingDamage(kind, baseDamage);
    const width = reach - spec.startOffset;
    const boxX = this.facing === 1 ? this.x + spec.startOffset : this.x - reach;
    const boxY = this.y - spec.boxTopOffset;

    const box: AttackBox = {
      x: boxX,
      y: boxY,
      width,
      height: spec.boxHeight,
      damage: scaledDamage,
      knockbackX: knockbackX * this.facing,
      knockbackY,
      hitstunMs,
      aimZone: spec.aimZone,
      kind: spec.kind,
      stunDamage,
    };

    if (hobble !== undefined) {
      box.hobble = hobble;
    }

    return box;
  }

  public hasConnectedCurrentAttack(): boolean {
    return this.currentAttack !== null && this.currentAttack.connected;
  }

  public markAttackConnected(): void {
    if (this.currentAttack !== null) {
      this.currentAttack.connected = true;
    }
    this.comboCount += 1;
    this.comboResetTimerMs = COMBO_RESET_MS;
    this.gainXp(14 + Math.min(this.comboCount, 6) * 3);
  }

  public getHurtBox(): HurtBox | null {
    if (this.action === 'ko' || this.dodgeInvulnMs > 0) {
      return null;
    }
    if (this.action === 'knockdown' && this.isGrounded) {
      return null;
    }

    const lowProfile =
      this.isCrouching ||
      this.action === 'crouch' ||
      this.action === 'roll' ||
      (this.action === 'attack' &&
        this.currentAttack !== null &&
        ATTACK_SPECS[this.currentAttack.kind].lowProfile);

    if (lowProfile) {
      return {
        x: this.x - CROUCH_HURTBOX_HALF_WIDTH,
        y: this.y - CROUCH_HEIGHT,
        width: CROUCH_HURTBOX_HALF_WIDTH * 2,
        height: CROUCH_HEIGHT,
      };
    }

    return {
      x: this.x - HURTBOX_HALF_WIDTH,
      y: this.y - STANDING_HEIGHT,
      width: HURTBOX_HALF_WIDTH * 2,
      height: STANDING_HEIGHT,
    };
  }

  public receiveHit(attack: IncomingHit, attackerX: number): HitResult {
    if (this.action === 'ko' || this.dodgeInvulnMs > 0) {
      return {
        landed: false,
        blocked: false,
        autoBlocked: false,
        stunned: false,
        hobbleApplied: null,
        damageDealt: 0,
      };
    }
    if (this.action === 'knockdown' && this.isGrounded) {
      return {
        landed: false,
        blocked: false,
        autoBlocked: false,
        stunned: false,
        hobbleApplied: null,
        damageDealt: 0,
      };
    }

    const awayDir: 1 | -1 =
      this.x === attackerX ? (this.facing === 1 ? -1 : 1) : this.x > attackerX ? 1 : -1;

    const resistMult = Math.max(
      0.25,
      1 - this.stats.endurance * STAT_EFFECTS.endurance.damageResistPerPt,
    );

    // Super-armor check during active/startup frames of Haymaker Rush
    const hasSuperArmor =
      this.action === 'special' &&
      this.currentAttack !== null &&
      this.currentAttack.kind === 'special_rush' &&
      this.currentAttack.elapsedMs <
        ATTACK_SPECS.special_rush.startupMs + ATTACK_SPECS.special_rush.activeMs;

    if (!hasSuperArmor && Math.abs(attackerX - this.x) > 2) {
      this.facing = attackerX > this.x ? 1 : -1;
    }

    // 1. Manual guard check
    const canGuard = this.canGuardAttack(attack.aimZone);
    if (canGuard && this.action === 'block' && this.perfectBlockMs > 0) {
      this.blockFlashMs = 220;
      this.gainXp(15);
      this.render();
      return {
        landed: false,
        blocked: true,
        autoBlocked: false,
        perfectBlock: true,
        stunned: false,
        hobbleApplied: null,
        damageDealt: 0,
      };
    }
    if (canGuard) {
      const chipDamage = Math.max(1, Math.round(attack.damage * resistMult * BLOCK_DAMAGE_TAKEN.manual));
      this.hp = Math.max(0, this.hp - chipDamage);
      this.stamina = Math.max(0, this.stamina - 12);
      this.staminaRegenDelayMs = 450;
      this.vx = awayDir * Math.max(120, Math.abs(attack.knockbackX) * 0.45);
      this.blockFlashMs = 150;
      this.blockStunMs = 130;
      this.gainXp(8);

      if (this.hp <= 0) {
        this.hp = 0;
        this.enterKo(awayDir, Math.abs(attack.knockbackX));
      } else {
        this.action = 'block';
        this.isBlocking = true;
      }

      this.render();
      return {
        landed: false,
        blocked: true,
        autoBlocked: false,
        stunned: false,
        hobbleApplied: null,
        damageDealt: chipDamage,
      };
    }

    // 2. Intuition Auto-Defend when grounded in 'idle' or 'walk'
    const autoBlockChance =
      this.stats.intuition * STAT_EFFECTS.intuition.autoBlockChancePerPt;
    if (
      this.isGrounded &&
      (this.action === 'idle' || this.action === 'walk') &&
      autoBlockChance > 0 &&
      Math.random() < autoBlockChance
    ) {
      const mitigatedDamage = Math.max(1, Math.round(attack.damage * resistMult * BLOCK_DAMAGE_TAKEN.auto));
      this.hp = Math.max(0, this.hp - mitigatedDamage);
      this.isCrouching = attack.aimZone === 'low';
      this.vx = awayDir * Math.max(95, Math.abs(attack.knockbackX) * 0.35);
      this.blockFlashMs = 175;
      this.blockStunMs = 140;
      this.gainXp(10);

      if (this.hp <= 0) {
        this.hp = 0;
        this.enterKo(awayDir, Math.abs(attack.knockbackX));
      } else {
        this.action = 'block';
        this.isBlocking = true;
      }

      this.render();
      return {
        landed: false,
        blocked: true,
        autoBlocked: true,
        stunned: false,
        hobbleApplied: null,
        damageDealt: mitigatedDamage,
      };
    }

    // 3. Super-armor absorb during Haymaker Rush (ignores hitstun, 50% reduced damage)
    if (hasSuperArmor) {
      const armoredDamage = Math.max(1, Math.round(attack.damage * resistMult * 0.5));
      this.hp = Math.max(0, this.hp - armoredDamage);
      this.hitFlashMs = 130;

      let hobbleApplied: HobbleKind | null = null;
      if (this.hp > 0 && attack.hobble !== undefined) {
        hobbleApplied = this.applyHobble(attack.hobble);
      }

      if (this.hp <= 0) {
        this.hp = 0;
        this.enterKo(awayDir, Math.abs(attack.knockbackX));
      } else {
        this.stunMeter = Math.min(95, this.stunMeter + (attack.stunDamage ?? 20) * 0.5);
      }

      this.render();
      return {
        landed: true,
        blocked: false,
        autoBlocked: false,
        stunned: false,
        hobbleApplied,
        damageDealt: armoredDamage,
      };
    }

    // 4. Clean unblocked hit
    const damageDealt = Math.max(1, Math.round(attack.damage * resistMult));
    this.hp = Math.max(0, this.hp - damageDealt);
    this.comboCount = 0;
    this.comboResetTimerMs = 0;
    this.currentAttack = null;
    this.isBlocking = false;
    this.blockStunMs = 0;
    this.hitFlashMs = 155;

    let hobbleApplied: HobbleKind | null = null;
    if (attack.hobble !== undefined) {
      hobbleApplied = this.applyHobble(attack.hobble);
    }

    if (this.hp <= 0) {
      this.hp = 0;
      this.enterKo(awayDir, Math.abs(attack.knockbackX));
      this.render();
      return {
        landed: true,
        blocked: false,
        autoBlocked: false,
        stunned: false,
        hobbleApplied,
        damageDealt,
      };
    }

    // Accumulate Stun Meter & check for dizzy stun threshold
    this.stunMeter = Math.min(100, this.stunMeter + (attack.stunDamage ?? 20));
    let stunned = false;

    if (this.stunMeter >= 100) {
      this.stunMeter = 0;
      stunned = true;
      this.action = 'stunned';
      this.isCrouching = false;
      this.stateTimerMs = STUNNED_DURATION_MS;
      this.vx = awayDir * Math.min(220, Math.abs(attack.knockbackX) * 0.65);
      if (!this.isGrounded && attack.knockbackY < 0) {
        this.vy = Math.max(attack.knockbackY * 0.5, -220);
      }
      this.render();
      return {
        landed: true,
        blocked: false,
        autoBlocked: false,
        stunned,
        hobbleApplied,
        damageDealt,
      };
    }

    this.vx = awayDir * Math.abs(attack.knockbackX);
    if (attack.knockbackY < 0) {
      this.vy = attack.knockbackY;
      this.isGrounded = false;
    }

    if (attack.kind === 'low_sweep' || attack.kind === 'slide_attack' || attack.kind === 'flip') {
      this.action = 'knockdown';
      this.isCrouching = false;
      this.stateTimerMs = Math.max(480, attack.hitstunMs);
      this.vy = Math.min(this.vy, attack.knockbackY < 0 ? attack.knockbackY : -220);
      this.isGrounded = false;
    } else {
      this.action = 'hitstun';
      this.isCrouching = false;
      this.stateTimerMs = Math.max(160, attack.hitstunMs);
    }

    this.render();
    return {
      landed: true,
      blocked: false,
      autoBlocked: false,
      stunned: false,
      hobbleApplied,
      damageDealt,
    };
  }

  /** Returns the grapple taps made since the last call. */
  public takeGrappleTaps(): number {
    const taps = this.pendingGrappleTaps;
    this.pendingGrappleTaps = 0;
    return taps;
  }

  public preventGrabs(durationMs: number): void {
    this.grabImmuneMs = durationMs;
  }

  public canStartGrapple(): boolean {
    return (
      this.isGrounded &&
      this.blockStunMs <= 0 &&
      (this.action === 'idle' ||
        this.action === 'walk' ||
        this.action === 'crouch' ||
        this.action === 'block')
    );
  }

  /** Grabs beat blocking, but not a dodge, a jump, or a strike that's already on its way. */
  public canBeGrabbed(): boolean {
    if (!this.isGrounded || this.hp <= 0 || this.dodgeInvulnMs > 0 || this.grabImmuneMs > 0) {
      return false;
    }
    if (this.action === 'attack' && this.currentAttack !== null) {
      const spec = ATTACK_SPECS[this.currentAttack.kind];
      return this.currentAttack.elapsedMs > spec.startupMs + spec.activeMs;
    }
    return (
      this.action === 'idle' ||
      this.action === 'walk' ||
      this.action === 'crouch' ||
      this.action === 'block' ||
      this.action === 'hitstun' ||
      this.action === 'stunned' ||
      this.action === 'frustrated'
    );
  }

  public enterGrapple(role: 'grapple' | 'grabbed', facing: 1 | -1): void {
    this.action = role;
    this.facing = facing;
    this.vx = 0;
    this.vy = 0;
    this.currentAttack = null;
    this.isBlocking = false;
    this.isCrouching = false;
    this.blockStunMs = 0;
    this.pendingGrappleTaps = 0;
    this.clearBufferedInput();
    this.setGrapplePose(null, 0, 0);
  }

  public setGrapplePose(move: GrappleMove | null, windup: number, recovery: number): void {
    this.grapplePose = { move, windup, recovery };
    this.render();
  }

  public leaveGrapple(): void {
    if (this.action === 'grapple' || this.action === 'grabbed') {
      this.action = 'idle';
      this.render();
    }
  }

  /** Counts a landed grapple move toward the combo and returns its damage. */
  public landGrappleMove(move: GrappleMove): number {
    const spec = GRAPPLE_MOVES[move];
    this.comboCount += 1;
    this.comboResetTimerMs = COMBO_RESET_MS;
    this.gainXp(18);
    const isLimbHurt =
      (spec.limb === 'arm' && this.hobbles.armHurtMs > 0) ||
      (spec.limb === 'leg' && this.hobbles.limpMs > 0);
    const strengthMult = 1 + this.stats.strength * STAT_EFFECTS.strength.damageMultPerPt;
    return Math.max(1, Math.round(spec.damage * strengthMult * (isLimbHurt ? HURT_LIMB_DAMAGE : 1)));
  }

  /** Knocked off balance after a strike meets a perfect block. */
  public stagger(durationMs: number, awayDir: 1 | -1): void {
    if (this.action !== 'attack' || !this.isGrounded) {
      return;
    }
    this.action = 'hitstun';
    this.currentAttack = null;
    this.isCrouching = false;
    this.stateTimerMs = durationMs;
    this.vx = awayDir * 90;
    this.clearBufferedInput();
    this.render();
  }

  public reset(x: number, facing: 1 | -1): void {
    this.clearRoundTransientState();

    this.x = x;
    this.y = this.stageConfig.groundY;
    this.vx = 0;
    this.vy = 0;
    this.facing = facing;

    this.maxHp = this.baseMaxHp + this.stats.endurance * STAT_EFFECTS.endurance.maxHpPerPt;
    this.hp = this.maxHp;
    this.stamina = this.maxStamina;
    this.comboCount = 0;
    this.comboResetTimerMs = 0;

    this.action = 'idle';
    this.isGrounded = true;
    this.isCrouching = false;
    this.wasCrouching = false;
    this.isBlocking = false;
    this.airAttackUsed = false;

    this.stateTimerMs = 0;
    this.dodgeInvulnMs = 0;
    this.ghostSampleTimerMs = 0;
    this.dodgeGhosts.length = 0;

    this.currentAttack = null;
    this.jabChainWindowMs = 0;
    this.crouchRiseTimerMs = 0;
    this.hitFlashMs = 0;
    this.blockFlashMs = 0;
    this.blockStunMs = 0;
    this.perfectBlockMs = 0;
    this.perfectBlockRetryMs = 0;
    this.grabImmuneMs = 0;
    this.pendingGrappleTaps = 0;
    this.clearBufferedInput();
    this.staminaRegenDelayMs = 0;

    this.render();
  }

  public setVictory(): void {
    if (this.action === 'ko') {
      return;
    }
    this.action = 'victory';
    this.currentAttack = null;
    this.isBlocking = false;
    this.isCrouching = false;
    this.dodgeInvulnMs = 0;
    this.vx = 0;
    this.render();
  }

  public destroy(): void {
    if (this.isDestroyed) {
      return;
    }
    this.isDestroyed = true;
    this.scene.events.off('prerender', this.handlePreRender, this);
    this.graphics.destroy();
  }

  private getEffectiveFloorY(): number {
    return this.supportY !== null
      ? Math.min(this.stageConfig.groundY, this.supportY)
      : this.stageConfig.groundY;
  }

  private getEffectiveWalkSpeed(): number {
    const speedStatMult = 1 + this.stats.speed * STAT_EFFECTS.speed.moveMultPerPt;
    const boostMult = this.speedBoostMs > 0 ? 1.35 : 1;
    const limpMult = this.hobbles.limpMs > 0 ? 0.72 : 1;
    return WALK_SPEED * speedStatMult * boostMult * limpMult;
  }

  private getEffectiveDodgeSpeed(): number {
    const speedStatMult = 1 + this.stats.speed * STAT_EFFECTS.speed.moveMultPerPt;
    return DODGE_SPEED * speedStatMult;
  }

  private getEffectiveJumpVy(): number {
    const limpMult = this.hobbles.limpMs > 0 ? 0.86 : 1;
    return JUMP_VY * limpMult;
  }

  private getEffectiveRecoveryMs(spec: AttackSpec): number {
    const speedFactor = Math.max(
      0.35,
      1 - this.stats.speed * STAT_EFFECTS.speed.recoveryReductionPerPt,
    );
    const slowFactor = this.hobbles.slowReactMs > 0 ? 1.28 : 1;
    return spec.recoveryMs * speedFactor * slowFactor;
  }

  private computeOutgoingDamage(kind: AttackKind, baseDamage: number): number {
    if (kind === 'cyber_shot') {
      return baseDamage;
    }
    const strengthMult = 1 + this.stats.strength * STAT_EFFECTS.strength.damageMultPerPt;
    const isPunch =
      kind === 'jab' ||
      kind === 'cross' ||
      kind === 'hook' ||
      kind === 'elbow' ||
      kind === 'uppercut' ||
      kind === 'body_shot' ||
      kind === 'low_punch' ||
      kind === 'air_punch' ||
      kind === 'special_rush';
    const isLimbHurt = isPunch ? this.hobbles.armHurtMs > 0 : this.hobbles.limpMs > 0;
    const limbMult = isLimbHurt ? HURT_LIMB_DAMAGE : 1;
    return Math.max(1, Math.round(baseDamage * strengthMult * limbMult));
  }

  private applyHobble(kind: HobbleKind): HobbleKind {
    switch (kind) {
      case 'limp':
        this.hobbles.limpMs = LIMP_DURATION_MS;
        return 'limp';
      case 'arm_hurt':
        this.hobbles.armHurtMs = ARM_HURT_DURATION_MS;
        return 'arm_hurt';
      case 'slow_react':
        this.hobbles.slowReactMs = SLOW_REACT_DURATION_MS;
        return 'slow_react';
    }
  }

  private handlePreRender(): void {
    if (this.isDestroyed) {
      return;
    }
    if (this.x !== this.lastRenderedX || this.y !== this.lastRenderedY) {
      this.render();
    }
  }

  private tickTimers(dtMs: number): void {
    this.grabImmuneMs = Math.max(0, this.grabImmuneMs - dtMs);
    this.perfectBlockMs = Math.max(0, this.perfectBlockMs - dtMs);
    this.perfectBlockRetryMs = Math.max(0, this.perfectBlockRetryMs - dtMs);
    if (this.hitFlashMs > 0) {
      this.hitFlashMs = Math.max(0, this.hitFlashMs - dtMs);
    }
    if (this.blockFlashMs > 0) {
      this.blockFlashMs = Math.max(0, this.blockFlashMs - dtMs);
    }
    if (this.bufferedInput !== null && !this.isCommittedToMove()) {
      this.bufferedInputMs -= dtMs;
      if (this.bufferedInputMs <= 0) {
        this.clearBufferedInput();
      }
    }
    if (this.blockStunMs > 0) {
      this.blockStunMs = Math.max(0, this.blockStunMs - dtMs);
    }
    if (this.staminaRegenDelayMs > 0) {
      this.staminaRegenDelayMs = Math.max(0, this.staminaRegenDelayMs - dtMs);
    }
    if (this.jabChainWindowMs > 0) {
      this.jabChainWindowMs = Math.max(0, this.jabChainWindowMs - dtMs);
    }
    if (this.crouchRiseTimerMs > 0) {
      this.crouchRiseTimerMs = Math.max(0, this.crouchRiseTimerMs - dtMs);
    }
    if (this.dodgeInvulnMs > 0) {
      this.dodgeInvulnMs = Math.max(0, this.dodgeInvulnMs - dtMs);
    }
    if (this.speedBoostMs > 0) {
      this.speedBoostMs = Math.max(0, this.speedBoostMs - dtMs);
    }

    if (this.hobbles.limpMs > 0) {
      this.hobbles.limpMs = Math.max(0, this.hobbles.limpMs - dtMs);
    }
    if (this.hobbles.armHurtMs > 0) {
      this.hobbles.armHurtMs = Math.max(0, this.hobbles.armHurtMs - dtMs);
    }
    if (this.hobbles.slowReactMs > 0) {
      this.hobbles.slowReactMs = Math.max(0, this.hobbles.slowReactMs - dtMs);
    }

    if (this.stunMeter > 0 && this.action !== 'stunned') {
      this.stunMeter = Math.max(0, this.stunMeter - STUN_DECAY_PER_SEC * (dtMs / 1000));
    }

    if (this.comboCount > 0) {
      this.comboResetTimerMs -= dtMs;
      if (this.comboResetTimerMs <= 0) {
        this.comboCount = 0;
        this.comboResetTimerMs = 0;
      }
    }

    for (let i = this.dodgeGhosts.length - 1; i >= 0; i--) {
      this.dodgeGhosts[i].ageMs += dtMs;
      if (this.dodgeGhosts[i].ageMs >= GHOST_MAX_AGE_MS) {
        this.dodgeGhosts.splice(i, 1);
      }
    }
  }

  private gainXp(amount: number): void {
    this.xp += amount;
    while (this.xp >= 100) {
      this.xp -= 100;
      this.skillLevel += 1;
    }
  }

  private regenerateStamina(dt: number, ratePerSec: number): void {
    if (this.staminaRegenDelayMs > 0 || this.stamina >= this.maxStamina) {
      return;
    }
    const enduranceMult =
      1 + this.stats.endurance * STAT_EFFECTS.endurance.staminaRegenMultPerPt;
    this.stamina = Math.min(this.maxStamina, this.stamina + ratePerSec * enduranceMult * dt);
  }

  private canGuardAttack(aimZone: AimZone): boolean {
    if ((this.action !== 'block' && !this.isBlocking) || this.stamina < 4) {
      return false;
    }
    if (this.isCrouching) {
      return aimZone === 'low' || aimZone === 'mid';
    }
    return aimZone === 'high' || aimZone === 'mid';
  }

  private enterKo(awayDir: 1 | -1, knockbackMag: number): void {
    this.action = 'ko';
    this.currentAttack = null;
    this.isBlocking = false;
    this.isCrouching = false;
    this.dodgeInvulnMs = 0;
    this.vx = awayDir * Math.max(220, knockbackMag * 0.85);
    if (this.isGrounded || this.vy >= -80) {
      this.vy = -290;
      this.isGrounded = false;
    }
  }

  private clearBufferedInput(): void {
    this.bufferedInput = null;
    this.bufferedInputMs = 0;
  }

  /** True while the fighter is committed to a move and cannot start a new one yet. */
  private isCommittedToMove(): boolean {
    return (
      this.action === 'attack' ||
      this.action === 'special' ||
      this.action === 'dodge' ||
      this.action === 'roll' ||
      this.action === 'backflip' ||
      this.blockStunMs > 0
    );
  }

  /**
   * Stores attack presses the fighter can't act on yet, and hands the stored press back
   * on the first frame they can. A newer press always replaces an older one.
   */
  private resolveBufferedInput(input: InputState): InputState {
    this.rememberAttackInput(input);
    const buffered = this.bufferedInput;
    if (buffered === null || this.isCommittedToMove()) {
      return input;
    }

    const canStart = this.isGrounded || (!this.airAttackUsed && !buffered.specialJustPressed);
    if (!canStart) {
      return input;
    }

    this.clearBufferedInput();
    if (hasAttackIntent(input)) {
      return { ...input, grappleTaps: buffered.grappleTaps };
    }
    return {
      ...input,
      aimY: buffered.aimY,
      crouchHeld: buffered.crouchHeld,
      punchJustPressed: buffered.punchJustPressed,
      kickJustPressed: buffered.kickJustPressed,
      specialJustPressed: buffered.specialJustPressed,
      rightStickAttack: buffered.rightStickAttack,
      grappleTaps: buffered.grappleTaps,
    };
  }

  private selectTriggeredAttack(
    input: InputState,
    crouching = this.isCrouching || input.crouchHeld,
  ): AttackKind | null {
    const sector: RightStickSector | null = input.rightStickAttack ?? null;

    if (!this.isGrounded) {
      if (this.airAttackUsed) {
        return null;
      }
      if (sector !== null) {
        return isRightStickHitSector(sector) ? 'air_punch' : 'air_kick';
      }
      if (input.punchJustPressed) {
        return 'air_punch';
      }
      if (input.kickJustPressed) {
        return 'air_kick';
      }
      return null;
    }

    if (sector !== null) {
      if (crouching) {
        if (sector === 'body_shot') {
          return 'body_shot';
        }
        if (sector === 'straight_punch' || sector === 'low_punch') {
          return 'low_punch';
        }
        if (
          sector === 'straight_kick' ||
          sector === 'lower_kick' ||
          sector === 'leg_kick' ||
          sector === 'low_sweep'
        ) {
          return 'low_sweep';
        }
      }

      switch (sector) {
        case 'uppercut':
          return 'uppercut';
        case 'hook':
          return 'hook';
        case 'elbow':
          return 'elbow';
        case 'straight_punch':
          return this.jabChainWindowMs > 0 ? 'cross' : 'jab';
        case 'body_shot':
          return 'body_shot';
        case 'low_punch':
          return 'low_punch';
        case 'high_kick':
          return 'high_kick';
        case 'higher_kick':
          return 'higher_kick';
        case 'straight_kick':
          return 'front_kick';
        case 'lower_kick':
          return 'lower_kick';
        case 'leg_kick':
          return 'leg_kick';
        case 'low_sweep':
          return 'low_sweep';
        case 'stomp':
          return 'stomp';
      }
    }

    if (input.punchJustPressed) {
      if (input.aimY < -0.4 || (this.crouchRiseTimerMs > 0 && !input.crouchHeld)) {
        return 'uppercut';
      }
      if (crouching || input.aimY > 0.4) {
        return 'low_punch';
      }
      if (this.jabChainWindowMs > 0) {
        return 'cross';
      }
      return 'jab';
    }

    if (input.kickJustPressed) {
      if (crouching || input.aimY > 0.4) {
        return 'low_sweep';
      }
      if (input.aimY < -0.4) {
        return 'high_kick';
      }
      return 'front_kick';
    }

    return null;
  }

  private startAttack(kind: AttackKind): void {
    const spec = ATTACK_SPECS[kind];
    this.action = 'attack';
    this.isBlocking = false;
    this.isCrouching = spec.lowProfile;
    this.currentAttack = {
      kind,
      elapsedMs: 0,
      connected: false,
      pulseIndex: 0,
    };

    if (kind === 'cross') {
      this.jabChainWindowMs = 0;
    }
    if (kind === 'uppercut') {
      this.crouchRiseTimerMs = 0;
    }

    if (this.stamina > 0) {
      this.stamina = Math.max(0, this.stamina - spec.staminaCost);
      this.staminaRegenDelayMs = Math.max(this.staminaRegenDelayMs, 260);
    }

    if (kind === 'air_kick') {
      this.airAttackUsed = true;
      if (this.vx * this.facing < 295) {
        this.vx = this.facing * 295;
      }
      this.vy = Math.min(this.vy, 70);
    } else if (kind === 'air_punch') {
      this.airAttackUsed = true;
      if (this.vx * this.facing < 250) {
        this.vx = this.facing * 250;
      }
      this.vy = Math.min(this.vy, 85);
    } else {
      this.vx = this.facing * spec.lungeVx;
      if (kind === 'slide_attack') {
        const currentPose = this.computeWorldPose();
        this.dodgeGhosts.push({
          joints: offsetJoints(currentPose, -this.facing * 20, 0),
          facing: this.facing,
          ageMs: 35,
        });
        this.ghostSampleTimerMs = 60;
      }
    }
  }

  private startSpecial(): void {
    let kind: AttackKind;
    if (this.armedCyberShots > 0) {
      this.armedCyberShots -= 1;
      kind = 'cyber_shot';
    } else {
      if (this.combatPoints >= SPECIAL_COST) {
        this.combatPoints = clamp(this.combatPoints - SPECIAL_COST, 0, MAX_COMBAT_POINTS);
      } else if (this.storedSpecials > 0) {
        this.storedSpecials -= 1;
      }
      kind = 'special_rush';
    }

    const spec = ATTACK_SPECS[kind];
    this.action = 'special';
    this.isBlocking = false;
    this.isCrouching = false;
    this.jabChainWindowMs = 0;
    this.currentAttack = {
      kind,
      elapsedMs: 0,
      connected: false,
      pulseIndex: 0,
    };
    this.vx = this.facing * spec.lungeVx;

    if (kind === 'special_rush') {
      const currentPose = this.computeWorldPose();
      this.dodgeGhosts.push({
        joints: offsetJoints(currentPose, -this.facing * 22, 0),
        facing: this.facing,
        ageMs: 30,
      });
      this.ghostSampleTimerMs = 55;
    }
  }

  private updateSpecialState(dt: number, dtMs: number): void {
    if (this.currentAttack === null) {
      this.action = this.isGrounded ? 'idle' : 'fall';
      this.integratePhysics(dt);
      return;
    }

    this.currentAttack.elapsedMs += dtMs;
    const kind = this.currentAttack.kind;
    const spec = ATTACK_SPECS[kind];
    const recoveryMs = this.getEffectiveRecoveryMs(spec);
    const totalMs = spec.startupMs + spec.activeMs + recoveryMs;
    const elapsed = this.currentAttack.elapsedMs;

    if (kind === 'special_rush') {
      const nextPulse =
        elapsed < SPECIAL_PULSE_2_START_MS
          ? 0
          : elapsed < SPECIAL_PULSE_3_START_MS
            ? 1
            : 2;
      if (nextPulse > this.currentAttack.pulseIndex) {
        this.currentAttack.pulseIndex = nextPulse;
        this.currentAttack.connected = false;
      }

      if (elapsed < spec.startupMs + spec.activeMs) {
        const rushScale = nextPulse === 2 && elapsed > 395 ? 0.62 : 1;
        this.vx = this.facing * SPECIAL_RUSH_SPEED * rushScale;

        this.ghostSampleTimerMs -= dtMs;
        if (this.ghostSampleTimerMs <= 0) {
          this.ghostSampleTimerMs = 62;
          this.dodgeGhosts.push({
            joints: this.computeWorldPose(),
            facing: this.facing,
            ageMs: 0,
          });
          while (this.dodgeGhosts.length > 3) {
            this.dodgeGhosts.shift();
          }
        }
      } else if (this.isGrounded) {
        this.applyGroundFriction(dt, GROUND_FRICTION * 1.25);
      }
    } else {
      // 'cyber_shot' recoil settle
      if (this.isGrounded) {
        this.applyGroundFriction(dt, GROUND_FRICTION * 0.9);
      }
    }

    this.integratePhysics(dt);

    if (this.currentAttack !== null && this.currentAttack.elapsedMs >= totalMs) {
      this.currentAttack = null;
      this.isCrouching = false;
      this.action = this.isGrounded ? 'idle' : this.vy < 0 ? 'jump' : 'fall';
    }
  }

  private startBackflip(): void {
    const currentPose = this.computeWorldPose();
    this.action = 'backflip';
    this.vy = BACKFLIP_VY;
    this.vx = -this.facing * BACKFLIP_VX;
    this.isGrounded = false;
    this.airAttackUsed = false;
    this.isBlocking = false;
    this.isCrouching = false;
    this.currentAttack = null;
    this.dodgeInvulnMs = BACKFLIP_IFRAMES_MS;
    this.stateTimerMs = BACKFLIP_DURATION_MS;

    this.dodgeGhosts.length = 0;
    this.dodgeGhosts.push({
      joints: offsetJoints(currentPose, this.facing * 16, 4),
      facing: this.facing,
      ageMs: 40,
    });
    this.ghostSampleTimerMs = 70;
  }

  private updateBackflipState(dt: number, dtMs: number, input: InputState): void {
    this.stateTimerMs -= dtMs;
    this.ghostSampleTimerMs -= dtMs;

    const elapsedMs = BACKFLIP_DURATION_MS - Math.max(0, this.stateTimerMs);
    if (elapsedMs >= BACKFLIP_CANCEL_AFTER_MS && !this.isGrounded) {
      const midairAttack = this.selectTriggeredAttack(this.bufferedInput ?? input);
      if (midairAttack !== null) {
        this.clearBufferedInput();
        this.stateTimerMs = 0;
        this.dodgeInvulnMs = 0;
        this.startAttack(midairAttack);
        this.integratePhysics(dt);
        return;
      }
    }

    if (this.ghostSampleTimerMs <= 0 && this.stateTimerMs > 70) {
      this.ghostSampleTimerMs = 75;
      this.dodgeGhosts.push({
        joints: this.computeWorldPose(),
        facing: this.facing,
        ageMs: 0,
      });
      while (this.dodgeGhosts.length > 2) {
        this.dodgeGhosts.shift();
      }
    }

    this.regenerateStamina(dt, 18);
    this.integratePhysics(dt);

    if (!this.isGrounded && this.stateTimerMs <= 0) {
      this.stateTimerMs = 0;
      this.action = this.vy < 0 ? 'jump' : 'fall';
    }
  }

  private startRoll(): void {
    const currentPose = this.computeWorldPose();
    const lowStamina = this.stamina < ROLL_STAMINA_COST;
    this.stamina = Math.max(0, this.stamina - ROLL_STAMINA_COST);
    this.staminaRegenDelayMs = 340;

    const speedMult =
      (lowStamina ? 0.85 : 1) * (1 + this.stats.speed * STAT_EFFECTS.speed.moveMultPerPt);
    this.action = 'roll';
    this.isBlocking = false;
    this.isCrouching = true;
    this.currentAttack = null;
    this.dodgeDir = this.facing === 1 ? -1 : 1;
    this.stateTimerMs = ROLL_DURATION_MS;
    this.dodgeInvulnMs = ROLL_IFRAMES_MS;
    this.vx = -this.facing * ROLL_SPEED * speedMult;

    this.dodgeGhosts.length = 0;
    this.dodgeGhosts.push({
      joints: offsetJoints(currentPose, this.facing * 20, 0),
      facing: this.facing,
      ageMs: 40,
    });
    this.ghostSampleTimerMs = 65;
  }

  private updateRollState(dt: number, dtMs: number): void {
    this.stateTimerMs -= dtMs;
    this.ghostSampleTimerMs -= dtMs;

    if (this.ghostSampleTimerMs <= 0 && this.stateTimerMs > 45) {
      this.ghostSampleTimerMs = 65;
      this.dodgeGhosts.push({
        joints: this.computeWorldPose(),
        facing: this.facing,
        ageMs: 0,
      });
      while (this.dodgeGhosts.length > 2) {
        this.dodgeGhosts.shift();
      }
    }

    const baseRollSpeed =
      ROLL_SPEED * (1 + this.stats.speed * STAT_EFFECTS.speed.moveMultPerPt);
    const progress = 1 - Math.max(0, this.stateTimerMs) / ROLL_DURATION_MS;
    if (progress >= 0.74) {
      const ease = 1 - (progress - 0.74) / 0.26;
      const maxSpd = baseRollSpeed * Math.max(0.24, ease);
      if (Math.abs(this.vx) > maxSpd) {
        this.vx = Math.sign(this.vx) * maxSpd;
      }
    }

    this.integratePhysics(dt);

    if (this.stateTimerMs <= 0) {
      this.stateTimerMs = 0;
      this.isCrouching = false;
      this.vx *= 0.25;
      this.action = this.isGrounded ? 'idle' : 'fall';
    }
  }

  private startDodge(input: InputState): void {
    const dir: 1 | -1 =
      Math.abs(input.moveX) > 0.16
        ? input.moveX > 0
          ? 1
          : -1
        : this.facing === 1
          ? -1
          : 1;

    const dodgeSpeed = this.getEffectiveDodgeSpeed();
    this.stamina = Math.max(0, this.stamina - DODGE_STAMINA_COST);
    this.staminaRegenDelayMs = 380;
    this.action = 'dodge';
    this.isBlocking = false;
    this.isCrouching = false;
    this.currentAttack = null;
    this.dodgeDir = dir;
    this.stateTimerMs = DODGE_DURATION_MS;
    this.dodgeInvulnMs = DODGE_IFRAMES_MS;
    this.vx = dir * dodgeSpeed;

    // Seed two translucent sketched ink afterimage ghosts immediately
    const currentPose = this.computeWorldPose();
    this.dodgeGhosts.length = 0;
    this.dodgeGhosts.push(
      {
        joints: offsetJoints(currentPose, -dir * 38, 0),
        facing: this.facing,
        ageMs: 75,
      },
      {
        joints: offsetJoints(currentPose, -dir * 18, 0),
        facing: this.facing,
        ageMs: 25,
      },
    );
    this.ghostSampleTimerMs = 55;
  }

  private updateDodgeState(dt: number, dtMs: number): void {
    this.stateTimerMs -= dtMs;
    this.ghostSampleTimerMs -= dtMs;

    if (this.ghostSampleTimerMs <= 0 && this.stateTimerMs > 40) {
      this.ghostSampleTimerMs = 60;
      this.dodgeGhosts.push({
        joints: this.computeWorldPose(),
        facing: this.facing,
        ageMs: 0,
      });
      while (this.dodgeGhosts.length > 2) {
        this.dodgeGhosts.shift();
      }
    }

    const dodgeSpeed = this.getEffectiveDodgeSpeed();
    const progress = 1 - Math.max(0, this.stateTimerMs) / DODGE_DURATION_MS;
    if (progress < 0.72) {
      this.vx = this.dodgeDir * dodgeSpeed;
    } else {
      const ease = 1 - (progress - 0.72) / 0.28;
      this.vx = this.dodgeDir * dodgeSpeed * Math.max(0.2, ease);
    }

    this.integratePhysics(dt);

    if (this.stateTimerMs <= 0) {
      this.stateTimerMs = 0;
      this.vx *= 0.25;
      this.action = this.isGrounded ? 'idle' : 'fall';
    }
  }

  private updateAttackState(dt: number, dtMs: number, input: InputState): void {
    if (this.currentAttack === null) {
      this.action = this.isGrounded ? 'idle' : 'fall';
      this.integratePhysics(dt);
      return;
    }

    this.currentAttack.elapsedMs += dtMs;
    const currentKind = this.currentAttack.kind;
    const spec = ATTACK_SPECS[currentKind];
    const recoveryMs = this.getEffectiveRecoveryMs(spec);
    const totalMs = spec.startupMs + spec.activeMs + recoveryMs;
    const cancelWindowStartMs = spec.startupMs + spec.activeMs + 20;

    // Allow dodge or down-diagonal roll/slide canceling during recovery
    if (this.isGrounded && this.currentAttack.elapsedMs >= cancelWindowStartMs) {
      if (input.downDiagonalJustPressed) {
        const relMove = input.moveX * this.facing;
        if (relMove < -0.32) {
          this.startRoll();
          this.integratePhysics(dt);
          return;
        }
        if (relMove > 0.32 && currentKind !== 'slide_attack') {
          this.startAttack('slide_attack');
          this.integratePhysics(dt);
          return;
        }
      }

      if (input.dodgeJustPressed && this.stamina >= DODGE_STAMINA_COST) {
        this.startDodge(input);
        this.integratePhysics(dt);
        return;
      }

      // Light strikes chain early into a different remembered strike. Heavier strikes, and
      // repeats of the same strike, play the remembered press once this one finishes.
      if (this.bufferedInput !== null && isChainableAttack(currentKind)) {
        let nextKind = this.selectTriggeredAttack(
          this.bufferedInput,
          this.bufferedInput.crouchHeld,
        );
        if (currentKind === 'jab' && nextKind === 'jab') {
          nextKind = 'cross';
        }
        if (nextKind !== null && nextKind !== currentKind) {
          this.clearBufferedInput();
          this.startAttack(nextKind);
          this.integratePhysics(dt);
          return;
        }
      }
    }

    if (currentKind === 'slide_attack' && this.currentAttack.elapsedMs < spec.startupMs + spec.activeMs) {
      this.ghostSampleTimerMs -= dtMs;
      if (this.ghostSampleTimerMs <= 0) {
        this.ghostSampleTimerMs = 70;
        this.dodgeGhosts.push({
          joints: this.computeWorldPose(),
          facing: this.facing,
          ageMs: 0,
        });
        while (this.dodgeGhosts.length > 2) {
          this.dodgeGhosts.shift();
        }
      }
    }

    if (this.isGrounded) {
      const inActiveWindow = this.currentAttack.elapsedMs < spec.startupMs + spec.activeMs;
      const friction = inActiveWindow
        ? currentKind === 'slide_attack'
          ? GROUND_FRICTION * 0.24
          : GROUND_FRICTION * 0.42
        : GROUND_FRICTION * 1.1;
      this.applyGroundFriction(dt, friction);
    } else if (Math.abs(input.moveX) > 0.1) {
      const targetVx = clamp(input.moveX, -1, 1) * MAX_AIR_SPEED;
      this.vx = moveToward(this.vx, targetVx, AIR_ACCEL * 0.55 * dt);
    }

    this.integratePhysics(dt);

    if (this.currentAttack !== null && this.currentAttack.elapsedMs >= totalMs) {
      const finishedKind = this.currentAttack.kind;
      this.currentAttack = null;
      this.isCrouching = false;
      if (finishedKind === 'jab') {
        this.jabChainWindowMs = 270;
      }
      this.action = this.isGrounded ? 'idle' : this.vy < 0 ? 'jump' : 'fall';
    }
  }

  private updateStunState(dt: number, dtMs: number): void {
    this.stateTimerMs -= dtMs;
    if (this.isGrounded) {
      this.applyGroundFriction(dt, GROUND_FRICTION * 0.85);
    } else {
      this.applyGroundFriction(dt, HITSTUN_AIR_DRAG);
    }

    this.integratePhysics(dt);

    if (this.stateTimerMs <= 0) {
      this.stateTimerMs = 0;
      if (this.isGrounded) {
        this.action = 'idle';
      } else if (this.action === 'hitstun') {
        this.action = this.vy < 0 ? 'jump' : 'fall';
      }
    }
  }

  private updateDizzyStunState(dt: number, dtMs: number): void {
    this.stateTimerMs -= dtMs;
    if (this.isGrounded) {
      this.applyGroundFriction(dt, GROUND_FRICTION * 0.95);
    } else {
      this.applyGroundFriction(dt, HITSTUN_AIR_DRAG);
    }

    this.integratePhysics(dt);

    if (this.stateTimerMs <= 0) {
      this.stateTimerMs = 0;
      this.action = this.isGrounded ? 'idle' : this.vy < 0 ? 'jump' : 'fall';
    }
  }

  private updateFrustratedState(dt: number, dtMs: number): void {
    this.stateTimerMs -= dtMs;
    if (this.isGrounded) {
      this.applyGroundFriction(dt, GROUND_FRICTION);
    }

    this.integratePhysics(dt);

    if (this.stateTimerMs <= 0) {
      this.stateTimerMs = 0;
      this.action = this.isGrounded ? 'idle' : this.vy < 0 ? 'jump' : 'fall';
    }
  }

  private updateKoPhysics(dt: number): void {
    if (this.isGrounded) {
      this.applyGroundFriction(dt, GROUND_FRICTION * 0.75);
    } else {
      this.applyGroundFriction(dt, HITSTUN_AIR_DRAG * 0.6);
    }
    this.integratePhysics(dt);
  }

  private updateVictoryPhysics(dt: number, opponentX: number): void {
    if (this.isGrounded && Math.abs(opponentX - this.x) > 4) {
      this.facing = opponentX >= this.x ? 1 : -1;
    }
    if (this.isGrounded) {
      this.applyGroundFriction(dt, GROUND_FRICTION);
    }
    this.integratePhysics(dt);
  }

  private applyGroundFriction(dt: number, decel: number): void {
    this.vx = moveToward(this.vx, 0, decel * dt);
  }

  private integratePhysics(dt: number): void {
    const floorY = this.getEffectiveFloorY();
    if (this.isGrounded && this.y < floorY - 2) {
      this.isGrounded = false;
      this.isCrouching = false;
      this.isBlocking = false;
      if (
        this.action === 'idle' ||
        this.action === 'walk' ||
        this.action === 'crouch' ||
        this.action === 'block'
      ) {
        this.action = 'fall';
      }
    }

    if (!this.isGrounded) {
      this.vy += GRAVITY * dt;
    }

    this.x += this.vx * dt;
    this.y += this.vy * dt;

    if (this.y >= floorY && (this.vy >= 0 || floorY >= this.stageConfig.groundY)) {
      this.y = floorY;
      if (this.action === 'ko' && this.vy > 230) {
        this.vy = -this.vy * 0.24;
      } else {
        const wasAirborne = !this.isGrounded;
        this.vy = 0;
        this.isGrounded = true;
        this.airAttackUsed = false;

        if (
          wasAirborne &&
          this.action === 'attack' &&
          (this.currentAttack?.kind === 'air_kick' || this.currentAttack?.kind === 'air_punch')
        ) {
          this.currentAttack = null;
          this.action = 'idle';
          this.vx *= 0.4;
        } else if (
          wasAirborne &&
          (this.action === 'jump' || this.action === 'fall' || this.action === 'backflip')
        ) {
          this.stateTimerMs = 0;
          this.action = 'idle';
          if (Math.abs(this.vx) > WALK_SPEED) {
            this.vx *= 0.4;
          }
        }
      }
    }

    const minX = this.stageConfig.worldLeft + 42;
    const maxX = this.stageConfig.worldRight - 42;
    if (this.x < minX) {
      this.x = minX;
      if (this.vx < 0) {
        this.vx = 0;
      }
    } else if (this.x > maxX) {
      this.x = maxX;
      if (this.vx > 0) {
        this.vx = 0;
      }
    }
  }

  // ============================================================================
  // PROCEDURAL 11-JOINT SKELETON & NOTEBOOK BALLPOINT RENDERER
  // ============================================================================

  private render(): void {
    if (this.isDestroyed) {
      return;
    }

    this.lastRenderedX = this.x;
    this.lastRenderedY = this.y;

    const g = this.graphics;
    g.clear();

    const staticSeed = this.fighterSeedOffset;

    // 1. Elliptical cross-hatched ink ground shadow at effective floorY beneath fighter
    this.drawGroundShadow(g, staticSeed);

    // 2. Translucent sketched ink afterimage ghosts during dodge / roll / backflip / Haymaker Rush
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

    const pose = this.computeWorldPose();
    if (this.canUseSpecial() && this.action !== 'ko') {
      this.drawSpecialReadyFlames(g, pose);
    }

    // 3. Main articulated stick fighter skeleton
    const isHitFlashing = this.hitFlashMs > 0;
    const isInvulnShimmer = this.dodgeInvulnMs > 0;
    const mainColor = isHitFlashing ? this.accentColor : this.inkColor;
    const mainAlpha = isInvulnShimmer ? 0.76 : 1;

    this.drawSkeletonFigure(
      g,
      pose,
      this.facing,
      mainColor,
      this.accentColor,
      staticSeed,
      mainAlpha,
      false,
    );

    // 4. Motion swooshes, speed streaks, hobbles, stunned stars, frustrated gun toss & special VFX
    this.drawCombatAccents(g, pose, staticSeed);
  }

  /** Hand-drawn flames behind the fighter while a special is ready to use. */
  private drawSpecialReadyFlames(g: Phaser.GameObjects.Graphics, pose: SkeletonJoints): void {
    const frame = Math.floor(this.currentTimeMs / 120);
    const joints = Object.values(pose) as Vec2[];
    const xs = joints.map((joint) => joint.x);
    const ys = joints.map((joint) => joint.y);
    const centerX = (Math.min(...xs) + Math.max(...xs)) * 0.5;
    const halfWidth = clamp((Math.max(...xs) - Math.min(...xs)) * 0.5 + 9, 26, 44);
    const topY = Math.min(...ys) - HEAD_RADIUS - 6;
    const bottomY = Math.max(...ys) + 3;
    const height = bottomY - topY;

    // Each side is a chain of licks: a long outer curve sweeping up to a tip, then a short hook back in
    const outline = (scale: number, salt: number): Vec2[] => {
      const licks = 4;
      const curve = (points: Vec2[], from: Vec2, control: Vec2, to: Vec2): void => {
        for (let step = 1; step <= 5; step++) {
          const t = step / 5;
          const a = (1 - t) * (1 - t);
          const b = 2 * (1 - t) * t;
          points.push({
            x: a * from.x + b * control.x + t * t * to.x,
            y: a * from.y + b * control.y + t * t * to.y,
          });
        }
      };
      const lickHeight = height / licks;
      const tipSeed = this.fighterSeedOffset + salt + frame * 5.3;
      const crown = {
        x: centerX + SketchGraphics.jitter(tipSeed, 1, 8),
        y: topY - (12 + 12 * SketchGraphics.hashUnit(tipSeed, 2)) * scale,
      };
      const side = (dir: 1 | -1): Vec2[] => {
        const widthAt = (t: number): number =>
          halfWidth * scale * (0.5 + 0.5 * Math.sin(Math.PI * (0.18 + t * 0.72)));
        let root: Vec2 = { x: centerX + dir * widthAt(0) * 0.8, y: bottomY };
        const points: Vec2[] = [root];
        for (let i = 0; i < licks; i++) {
          const seed = this.fighterSeedOffset + salt + frame * 3.1 + i * 7.7 + dir * 40;
          const grow = 0.75 + 0.5 * SketchGraphics.hashUnit(seed, 3);
          const nextT = (i + 1) / licks;
          if (i === licks - 1) {
            curve(points, root, { x: root.x + dir * 13 * scale, y: root.y - lickHeight * 0.7 }, crown);
            break;
          }
          const tip = {
            x: centerX + dir * (widthAt(nextT) + 5 * grow * scale),
            y: root.y - lickHeight * (1.12 + 0.2 * grow),
          };
          curve(points, root, { x: root.x + dir * 15 * grow * scale, y: root.y - lickHeight * 0.5 }, tip);
          const nextRoot = {
            x: centerX + dir * widthAt(nextT) * 0.84,
            y: bottomY - lickHeight * (i + 1),
          };
          curve(points, tip, { x: tip.x - dir * 9 * scale, y: tip.y + lickHeight * 0.3 }, nextRoot);
          root = nextRoot;
        }
        return points;
      };
      return [...side(-1), ...side(1).reverse()];
    };

    const outer = outline(1, 0);
    const inner = outline(0.72, 200);
    g.fillStyle(0xf59e0b, 0.16);
    g.fillPoints(outer, true);
    g.fillStyle(0xfde047, 0.26);
    g.fillPoints(inner, true);
    g.lineStyle(2, 0xd97706, 0.8);
    g.strokePoints(outer, false);
    g.lineStyle(1.3, 0xdc2626, 0.35);
    g.strokePoints(inner, false);
  }

  private drawGroundShadow(g: Phaser.GameObjects.Graphics, seed: number): void {
    const floorY = this.getEffectiveFloorY();
    const heightAboveFloor = Math.max(0, floorY - this.y);
    const scale = Math.max(0.3, 1 / (1 + heightAboveFloor / 175));

    const widePoseFactor =
      this.action === 'ko' ||
      this.action === 'knockdown' ||
      (this.action === 'attack' && this.currentAttack?.kind === 'slide_attack')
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
    if (this.appearance.hasArmor) {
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
    if (this.appearance.hasArmor) {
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

    const windDrag = clamp(-this.vx * 0.045, -18, 18) - facing * 15;
    const verticalFlutter = clamp(-this.vy * 0.02, -10, 12);
    const wave1 = Math.sin(this.currentTimeMs * 0.013 + this.fighterSeedOffset) * 5.5;
    const wave2 = Math.cos(this.currentTimeMs * 0.011 + this.fighterSeedOffset + 1.1) * 6.5;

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

    if (this.action === 'ko') {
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

    if (this.action === 'stunned') {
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
      this.action === 'hitstun' ||
      this.action === 'knockdown' ||
      this.action === 'frustrated' ||
      this.hitFlashMs > 0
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

    if (this.action === 'victory') {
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
    if (this.action === 'attack' || this.action === 'special' || this.comboCount >= 2) {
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
    if (this.speedBoostMs > 0 && this.action !== 'ko') {
      const trailDir: 1 | -1 =
        Math.abs(this.vx) > 25 ? (this.vx > 0 ? -1 : 1) : (this.facing === 1 ? -1 : 1);
      const streakLenBase = Math.abs(this.vx) > 40 ? 34 : 18;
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

    // 2. Armed Cyber Gun sketched in front hand when equipped with shots
    if (
      this.armedCyberShots > 0 &&
      this.action !== 'ko' &&
      this.action !== 'knockdown' &&
      this.action !== 'frustrated'
    ) {
      this.drawSketchedRaygun(
        g,
        pose.frontHand.x,
        pose.frontHand.y,
        this.facing,
        0,
        0x0891b2,
        seed + 410,
        0.92,
      );
    }

    // 3. Active block guard brace arc
    if (this.action === 'block') {
      const guardRadius = this.isCrouching ? 28 : 34;
      const centerX = this.x + this.facing * 12;
      const centerY = this.isCrouching ? this.y - 44 : this.y - 88;
      const a1 = mirrorAngle(-0.68, this.facing);
      const a2 = mirrorAngle(0.68, this.facing);
      const guardAlpha = this.blockFlashMs > 0 ? 0.92 : 0.42;
      const guardThickness = this.blockFlashMs > 0 ? 3.4 : 2.1;

      SketchGraphics.sketchArc(
        g,
        centerX,
        centerY,
        guardRadius,
        a1,
        a2,
        this.accentColor,
        guardThickness,
        seed + 111.3,
        guardAlpha,
      );
    }

    // 4. Hurt sweat / ink shock ticks
    if (this.action === 'hitstun' || this.hitFlashMs > 0) {
      for (let i = 0; i < 3; i++) {
        const angle = mirrorAngle(Math.PI - 0.55 + i * 0.45, this.facing);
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
    if (this.action !== 'ko') {
      if (this.hobbles.limpMs > 0) {
        // Hurt knee ache ticks
        const kx = pose.frontKnee.x;
        const ky = pose.frontKnee.y;
        SketchGraphics.sketchLine(
          g,
          kx + this.facing * 5,
          ky - 4,
          kx + this.facing * 11,
          ky - 7,
          0xb91c1c,
          1.7,
          seed + 501,
          0.82,
          false,
        );
        SketchGraphics.sketchLine(
          g,
          kx + this.facing * 5,
          ky + 2,
          kx + this.facing * 11,
          ky + 5,
          0xb91c1c,
          1.7,
          seed + 505,
          0.82,
          false,
        );
      }

      if (this.hobbles.armHurtMs > 0) {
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

      if (this.hobbles.slowReactMs > 0) {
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
    if (this.action === 'stunned') {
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
        const orbitAngle = this.currentTimeMs * 0.0058 + (i * Math.PI * 2) / 3;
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

    // 7. Frustrated weapon mismatch: shake raygun with scribbled @#$! frustration spiral, then hurl gun onto floor!
    if (this.action === 'frustrated') {
      this.drawFrustratedRaygunToss(g, pose, seed + 600);
    }

    // 8. KO dizzy halo star above head
    if (this.action === 'ko') {
      const orbitX = pose.head.x + Math.cos(this.currentTimeMs * 0.006) * 8;
      const orbitY = pose.head.y - 22;
      SketchGraphics.sketchCircle(g, pose.head.x, orbitY, 13, this.accentColor, 1.5, seed + 160, 0.55);
      SketchGraphics.sketchBurst(g, orbitX, orbitY - 2, 6, 5, this.accentColor, 1.6, seed + 165, 0.85);
    }

    // 9. Acrobatic Spin Swooshes for Backflip & Ground Roll
    if (this.action === 'backflip') {
      const progress = clamp(1 - this.stateTimerMs / BACKFLIP_DURATION_MS, 0, 1);
      const spinAlpha = Math.sin(progress * Math.PI) * 0.72;
      if (spinAlpha > 0.06) {
        const arcCenter = -progress * Math.PI * 2;
        SketchGraphics.sketchArc(
          g,
          this.x,
          this.y - 62,
          44,
          mirrorAngle(arcCenter - 0.95, this.facing),
          mirrorAngle(arcCenter + 0.85, this.facing),
          this.accentColor,
          2.6,
          seed + 182,
          spinAlpha,
        );
      }
    } else if (this.action === 'roll') {
      const progress = clamp(1 - this.stateTimerMs / ROLL_DURATION_MS, 0, 1);
      const rollAlpha = Math.sin(progress * Math.PI) * 0.68;
      if (rollAlpha > 0.06) {
        const arcCenter = -progress * Math.PI * 2;
        SketchGraphics.sketchArc(
          g,
          this.x,
          this.y - 34,
          32,
          mirrorAngle(arcCenter - 0.9, this.facing),
          mirrorAngle(arcCenter + 0.8, this.facing),
          this.accentColor,
          2.4,
          seed + 191,
          rollAlpha,
        );
      }
    }

    // 10. Attack & Special Motion Swooshes / Beams
    if ((this.action === 'attack' || this.action === 'special') && this.currentAttack !== null) {
      const spec = ATTACK_SPECS[this.currentAttack.kind];
      const recoveryMs = this.getEffectiveRecoveryMs(spec);
      const elapsed = this.currentAttack.elapsedMs;
      const swooshStart = spec.startupMs * 0.65;
      const swooshEnd = spec.startupMs + spec.activeMs + recoveryMs * 0.35;

      if (elapsed >= swooshStart && elapsed <= swooshEnd) {
        const t = (elapsed - swooshStart) / Math.max(1, swooshEnd - swooshStart);
        const swooshAlpha = Math.sin(clamp(t, 0, 1) * Math.PI) * 0.9;
        if (swooshAlpha > 0.06) {
          this.drawAttackSwoosh(g, this.currentAttack.kind, pose, swooshAlpha, seed + 200);
        }
      }
    }
  }

  private drawSketchedRaygun(
    g: Phaser.GameObjects.Graphics,
    handX: number,
    handY: number,
    facing: 1 | -1,
    angleRad: number,
    barrelColor: number,
    seed: number,
    alpha: number,
  ): void {
    const cos = Math.cos(angleRad);
    const sin = Math.sin(angleRad);
    const toGunWorld = (lx: number, ly: number): Vec2 => {
      const fx = lx * facing;
      return {
        x: handX + fx * cos - ly * sin,
        y: handY + fx * sin + ly * cos,
      };
    };

    const gripBottom = toGunWorld(-2, 7);
    const gripTop = toGunWorld(0, -2);
    const barrelBack = toGunWorld(-4, -5);
    const barrelTip = toGunWorld(17, -5);
    const finTop = toGunWorld(3, -10);

    SketchGraphics.sketchLine(
      g,
      gripBottom.x,
      gripBottom.y,
      gripTop.x,
      gripTop.y,
      this.inkColor,
      2.3,
      seed + 1,
      alpha,
      false,
    );
    SketchGraphics.sketchLine(
      g,
      barrelBack.x,
      barrelBack.y,
      barrelTip.x,
      barrelTip.y,
      barrelColor,
      3.0,
      seed + 2,
      alpha,
      true,
    );
    SketchGraphics.sketchLine(
      g,
      gripTop.x,
      gripTop.y,
      finTop.x,
      finTop.y,
      barrelColor,
      1.8,
      seed + 3,
      alpha * 0.85,
      false,
    );
    const dishCenter = toGunWorld(14, -5);
    SketchGraphics.sketchCircle(g, dishCenter.x, dishCenter.y, 3.2, barrelColor, 1.5, seed + 4, alpha);
  }

  private drawFrustratedRaygunToss(
    g: Phaser.GameObjects.Graphics,
    pose: SkeletonJoints,
    seed: number,
  ): void {
    const progress = clamp(1 - this.stateTimerMs / FRUSTRATED_DURATION_MS, 0, 1);

    // Chaotic scribbled @#$! frustration tornado spiral + comic glyphs above head
    const cloudCx = pose.head.x - this.facing * 2;
    const cloudCy = pose.head.y - 30;
    const spiralPts: Vec2[] = [];
    const turns = 15;
    for (let i = 0; i <= turns; i++) {
      const u = i / turns;
      const ang = u * Math.PI * 5.2 + this.currentTimeMs * 0.025;
      const rx = (4 + u * 13) * (1 + SketchGraphics.jitter(seed, i * 2.1, 0.18));
      const ry = 3 + u * 7;
      spiralPts.push({
        x: cloudCx + Math.cos(ang) * rx,
        y: cloudCy + Math.sin(ang) * ry - u * 5,
      });
    }
    SketchGraphics.sketchPolyline(
      g,
      spiralPts,
      0xb91c1c,
      1.9,
      seed + 11,
      0.88,
      false,
      false,
    );

    // Sketched '#' and '!' frustration marks beside the scribble cloud
    const hashX = cloudCx + this.facing * 18;
    const hashY = cloudCy - 3;
    SketchGraphics.sketchLine(g, hashX - 3, hashY - 4, hashX - 4, hashY + 4, this.inkColor, 1.6, seed + 21, 0.9, false);
    SketchGraphics.sketchLine(g, hashX + 2, hashY - 4, hashX + 1, hashY + 4, this.inkColor, 1.6, seed + 22, 0.9, false);
    SketchGraphics.sketchLine(g, hashX - 5, hashY - 1.5, hashX + 4, hashY - 1.5, this.inkColor, 1.6, seed + 23, 0.9, false);
    SketchGraphics.sketchLine(g, hashX - 5, hashY + 2, hashX + 4, hashY + 2, this.inkColor, 1.6, seed + 24, 0.9, false);

    const bangX = cloudCx - this.facing * 18;
    SketchGraphics.sketchLine(g, bangX, hashY - 5, bangX, hashY + 1, 0xb91c1c, 2.1, seed + 25, 0.92, false);
    g.fillStyle(0xb91c1c, 0.92);
    g.fillCircle(bangX, hashY + 4.2, 1.4);

    if (progress < 0.52) {
      // Shaking the raygun in annoyance in front hand
      const shakeAngle = Math.sin(progress * Math.PI * 14) * 0.45;
      this.drawSketchedRaygun(
        g,
        pose.frontHand.x,
        pose.frontHand.y,
        this.facing,
        shakeAngle,
        0x0891b2,
        seed + 30,
        0.95,
      );
    } else {
      // Hurling the raygun along a spinning arc onto the floor!
      const tossT = clamp((progress - 0.52) / 0.48, 0, 1);
      const floorY = this.getEffectiveFloorY() - 5;
      const startX = pose.frontHand.x;
      const startY = pose.frontHand.y;
      const endX = this.x + this.facing * 56;
      const gunX = lerp(startX, endX, tossT);
      const arcLift = Math.sin(tossT * Math.PI) * -22;
      const gunY = lerp(startY, floorY, tossT * tossT) + arcLift;
      const spinAngle = tossT * Math.PI * 3.4 * this.facing;

      this.drawSketchedRaygun(
        g,
        gunX,
        gunY,
        this.facing,
        spinAngle,
        0x0891b2,
        seed + 40,
        1 - tossT * 0.25,
      );

      if (tossT > 0.82) {
        SketchGraphics.sketchBurst(g, gunX, floorY, 8, 5, 0x0891b2, 1.5, seed + 48, 0.75);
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
    const f = this.facing;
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
      case 'special_rush': {
        const pulse = this.currentAttack?.pulseIndex ?? 0;
        // Dramatic multi-arc Haymaker Rush ink trails + forward wind streaks
        SketchGraphics.sketchArc(
          g,
          this.x + f * 34,
          this.y - 98,
          56 + pulse * 8,
          mirrorAngle(-0.78, f),
          mirrorAngle(0.66, f),
          this.accentColor,
          3.6 + pulse * 0.4,
          seed + 31 + pulse * 7,
          alpha,
        );
        SketchGraphics.sketchArc(
          g,
          this.x + f * 26,
          this.y - 90,
          44 + pulse * 6,
          mirrorAngle(0.62, f),
          mirrorAngle(-0.72, f),
          0xd97706,
          2.8,
          seed + 35 + pulse * 5,
          alpha * 0.85,
        );
        for (let i = 0; i < 3; i++) {
          const sy = this.y - 114 + i * 24;
          SketchGraphics.sketchLine(
            g,
            this.x - f * (44 + i * 10),
            sy,
            this.x + f * 24,
            sy,
            this.accentColor,
            2.2,
            seed + 41 + i * 3,
            alpha * 0.8,
            false,
          );
        }
        if (pulse === 2) {
          const fistTip = pose.backHand;
          SketchGraphics.sketchBurst(
            g,
            fistTip.x + f * 8,
            fistTip.y,
            13,
            7,
            0xd97706,
            2.0,
            seed + 55,
            alpha * 0.92,
          );
        }
        break;
      }
      case 'cyber_shot': {
        // Sketched raygun in hand + 240px cyan/accent jagged lightning energy beam!
        this.drawSketchedRaygun(
          g,
          pose.frontHand.x,
          pose.frontHand.y,
          f,
          0,
          0x0891b2,
          seed + 60,
          0.98,
        );

        const elapsed = this.currentAttack?.elapsedMs ?? 0;
        const spec = ATTACK_SPECS.cyber_shot;
        if (elapsed >= spec.startupMs && elapsed <= spec.startupMs + spec.activeMs + 35) {
          const muzzleX = this.x + f * 26;
          const muzzleY = pose.frontHand.y - 5;
          const beamEnd = muzzleX + f * 230;
          const segments = 9;
          const boltA: Vec2[] = [];
          const boltB: Vec2[] = [];
          for (let i = 0; i <= segments; i++) {
            const u = i / segments;
            const bx = lerp(muzzleX, beamEnd, u);
            const envelope = i === 0 || i === segments ? 0 : 1;
            boltA.push({
              x: bx,
              y: muzzleY + SketchGraphics.jitter(seed, 70 + i * 3.1, 8.5) * envelope,
            });
            boltB.push({
              x: bx,
              y: muzzleY + SketchGraphics.jitter(seed, 95 + i * 4.7, 5.5) * envelope,
            });
          }

          // Core straight energy guide + twin jagged sketched lightning strands
          SketchGraphics.sketchLine(
            g,
            muzzleX,
            muzzleY,
            beamEnd,
            muzzleY,
            this.accentColor,
            2.2,
            seed + 64,
            alpha * 0.72,
            false,
          );
          SketchGraphics.sketchPolyline(g, boltA, 0x0891b2, 3.0, seed + 66, alpha, false, false);
          SketchGraphics.sketchPolyline(
            g,
            boltB,
            this.accentColor,
            1.8,
            seed + 68,
            alpha * 0.85,
            false,
            false,
          );
          SketchGraphics.sketchBurst(g, muzzleX, muzzleY, 11, 6, 0x0891b2, 1.9, seed + 69, alpha);
          SketchGraphics.sketchBurst(g, beamEnd, muzzleY, 9, 5, this.accentColor, 1.6, seed + 71, alpha * 0.85);
        }
        break;
      }
    }
  }

  /**
   * Computes all 11+ articulated joints in facing-local coordinates (+X = forward, +Y = down from feet)
   * using 2-segment analytic IK with shortened torso (~38px spine) and lengthened limbs (29/29 arms, 33/33 legs),
   * then mirrors to world space.
   */
  private computeWorldPose(): SkeletonJoints {
    const t = this.currentTimeMs * 0.001;
    let hipX = 0;
    let hipY = -62;
    let shoulderX = 3;
    let shoulderY = -100;
    let headOffsetX = 2;
    let headOffsetY = -20;

    const armJitter =
      this.hobbles.armHurtMs > 0 ? Math.sin(this.currentTimeMs * 0.045) * 2.2 : 0;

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

    switch (this.action) {
      case 'idle': {
        const bounce = Math.sin(t * 6.4 + this.fighterSeedOffset) * 2.0;
        const sway = Math.cos(t * 3.2 + this.fighterSeedOffset) * 1.5;
        const limpDip = this.hobbles.limpMs > 0 ? 3.5 : 0;
        hipX = sway;
        hipY = -61 + bounce + limpDip;
        shoulderX = 4 + sway * 1.1;
        shoulderY = -99 + bounce * 1.1 + limpDip;
        frontHandTarget = { x: 28 + sway, y: -101 + bounce * 1.2 + armJitter + limpDip };
        backHandTarget = { x: 12 + sway, y: -107 + bounce + limpDip };
        frontFootTarget = { x: 17, y: this.hobbles.limpMs > 0 ? -2 : 0 };
        backFootTarget = { x: -16, y: 0 };
        break;
      }

      case 'walk': {
        const localDir = this.vx * this.facing >= 0 ? 1 : -1;
        const rawSin = Math.sin(this.walkPhase);
        const isLimping = this.hobbles.limpMs > 0;
        const stride = isLimping ? (rawSin > 0 ? rawSin * 0.62 : rawSin * 1.05) : rawSin;
        const liftFront =
          Math.max(0, Math.cos(this.walkPhase)) * (isLimping ? 5.5 : 11);
        const liftBack =
          Math.max(0, -Math.cos(this.walkPhase)) * (isLimping ? 12.5 : 11);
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
        const recoil = this.blockFlashMs > 0 ? -4 : 0;
        if (this.isCrouching) {
          hipX = -4 + recoil;
          hipY = -35;
          shoulderX = 5 + recoil;
          shoulderY = -56;
          headOffsetX = 3;
          headOffsetY = -15;
          frontFootTarget = { x: 21, y: 0 };
          backFootTarget = { x: -19, y: 0 };
          frontHandTarget = { x: 21 + recoil, y: -67 };
          backHandTarget = { x: 16 + recoil, y: -60 };
        } else {
          hipX = -2 + recoil;
          hipY = -60;
          shoulderX = 2 + recoil;
          shoulderY = -98;
          headOffsetX = 0;
          headOffsetY = -19;
          frontFootTarget = { x: 19, y: 0 };
          backFootTarget = { x: -18, y: 0 };
          frontHandTarget = { x: 20 + recoil, y: -114 };
          backHandTarget = { x: 16 + recoil, y: -106 };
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
        const progress = clamp(1 - this.stateTimerMs / BACKFLIP_DURATION_MS, 0, 1);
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
        const progress = clamp(1 - this.stateTimerMs / ROLL_DURATION_MS, 0, 1);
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
        const localDodge = this.dodgeDir * this.facing;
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

      case 'frustrated': {
        const progress = clamp(1 - this.stateTimerMs / FRUSTRATED_DURATION_MS, 0, 1);
        if (progress < 0.52) {
          const shake = Math.sin(progress * Math.PI * 14) * 9;
          hipX = -2;
          hipY = -60;
          shoulderX = -5;
          shoulderY = -98;
          headOffsetX = -3;
          headOffsetY = -20;
          frontHandTarget = { x: 28, y: -115 + shake };
          backHandTarget = { x: -13, y: -117 - shake * 0.5 };
          frontFootTarget = { x: 17, y: 0 };
          backFootTarget = { x: -16, y: 0 };
        } else {
          // Whip arm down-forward to hurl the unusable cyber gun onto the floor!
          const slam = clamp((progress - 0.52) / 0.3, 0, 1);
          hipX = lerp(-2, 7, slam);
          hipY = -58;
          shoulderX = lerp(-5, 16, slam);
          shoulderY = -95;
          headOffsetX = 4;
          headOffsetY = -19;
          frontHandTarget = {
            x: lerp(28, 38, slam),
            y: lerp(-115, -58, slam),
          };
          backHandTarget = { x: -15, y: -107 };
          frontFootTarget = { x: 21, y: 0 };
          backFootTarget = { x: -16, y: 0 };
        }
        break;
      }

      case 'hitstun': {
        const snap = this.hitFlashMs > 0 ? 1 : 0.65;
        hipX = -3 * snap;
        hipY = -59;
        shoulderX = -12 * snap;
        shoulderY = -96;
        headOffsetX = -7 * snap;
        headOffsetY = -19;
        frontFootTarget = { x: 18, y: this.isGrounded ? 0 : -6 };
        backFootTarget = { x: -15, y: this.isGrounded ? 0 : -10 };
        frontHandTarget = { x: 15, y: -115 };
        backHandTarget = { x: -25, y: -109 };
        break;
      }

      case 'grapple': {
        const { move, windup, recovery } = this.grapplePose;
        const settle = 1 - recovery;
        hipX = 4;
        shoulderX = 12;
        shoulderY = -97;
        headOffsetX = 3;
        frontFootTarget = { x: 20, y: 0 };
        backFootTarget = { x: -20, y: 0 };
        frontHandTarget = { x: 38, y: -106 };
        backHandTarget = { x: 34, y: -92 };
        if (move === 'headbutt') {
          // Rear back, then snap the forehead forward
          const back = Math.sin(Math.min(1, windup / 0.65) * Math.PI) * 11;
          const snap = clamp((windup - 0.65) / 0.35, 0, 1) * settle;
          shoulderX = 12 - back + snap * 9;
          headOffsetX = 3 - back * 0.7 + snap * 15;
          headOffsetY = -20 + snap * 7;
        } else if (move === 'knee') {
          const drive = windup * windup * settle;
          hipX = 4 + drive * 9;
          hipY = -62;
          shoulderX = 12 - drive * 10;
          frontFootTarget = { x: lerp(20, 17, drive), y: lerp(0, -40, drive) };
          frontHandTarget = { x: 40, y: lerp(-106, -92, drive) };
          backHandTarget = { x: 36, y: lerp(-92, -84, drive) };
        } else if (move === 'flip') {
          // Hands follow the opponent up and over the shoulder
          const sweep = -0.1 - windup * Math.PI * 0.95;
          const reach = 40 * settle;
          hipY = -62 + Math.sin(windup * Math.PI) * 12;
          shoulderX = lerp(12, -16, windup) * settle;
          shoulderY = -97 + windup * 12 * settle;
          headOffsetX = lerp(3, -7, windup) * settle;
          frontHandTarget = {
            x: shoulderX + Math.cos(sweep) * reach + 24 * recovery,
            y: shoulderY + Math.sin(sweep) * reach,
          };
          backHandTarget = {
            x: shoulderX + Math.cos(sweep - 0.25) * reach * 0.86 + 12 * recovery,
            y: shoulderY + Math.sin(sweep - 0.25) * reach * 0.86,
          };
        }
        break;
      }

      case 'grabbed': {
        const { move, windup } = this.grapplePose;
        const struggle = Math.sin(this.currentTimeMs * 0.03) * 2.5;
        hipX = -4;
        hipY = -58;
        shoulderX = 4;
        shoulderY = -94;
        headOffsetX = 3;
        headOffsetY = -18;
        frontHandTarget = { x: 17, y: -72 + struggle };
        backHandTarget = { x: -8, y: -66 - struggle };
        if (move === 'knee') {
          // Pulled down onto the knee
          shoulderX = lerp(7, 17, windup);
          shoulderY = lerp(-94, -86, windup);
          headOffsetX = lerp(5, 13, windup);
          headOffsetY = lerp(-18, -12, windup);
        } else if (move === 'flip') {
          frontFootTarget = { x: lerp(17, 9, windup), y: -4 };
          backFootTarget = { x: lerp(-16, -12, windup), y: -2 };
          frontHandTarget = { x: 24, y: -112 + struggle };
          backHandTarget = { x: -20, y: -108 - struggle };
          spinAngleRad = windup * Math.PI * 1.5;
        }
        break;
      }

      case 'knockdown': {
        const gettingUp = this.isGrounded && this.stateTimerMs < 180;
        if (gettingUp) {
          const rise = 1 - this.stateTimerMs / 180;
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
          frontFootTarget = { x: 28, y: this.isGrounded ? -3 : -14 };
          backFootTarget = { x: 16, y: this.isGrounded ? -2 : -22 };
          frontHandTarget = { x: -14, y: -4 };
          backHandTarget = { x: -42, y: -6 };
        }
        break;
      }

      case 'ko': {
        if (!this.isGrounded) {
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
        const attackPose = this.computeAttackLocalPose();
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
      x: this.x + pt.x * this.facing,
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
    const atk = this.currentAttack;
    const kind: AttackKind = atk ? atk.kind : 'jab';
    const spec = ATTACK_SPECS[kind];
    const recoveryMs = this.getEffectiveRecoveryMs(spec);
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

      case 'special_rush': {
        const pulse = atk?.pulseIndex ?? 0;
        const rushStride = Math.sin(elapsed * 0.032) * 18;
        if (pulse === 0) {
          // Pulse 1: rapid driving front-hand hook
          return {
            hipX: lerp(0, 12, ext) - windup * 6,
            hipY: -57,
            shoulderX: lerp(6, 26, ext) - windup * 10,
            shoulderY: -94,
            headOffsetX: 6,
            headOffsetY: -19,
            frontHandTarget: { x: lerp(18, 78, ext), y: -99 },
            backHandTarget: { x: -8, y: -103 },
            frontFootTarget: { x: 18 + rushStride, y: -4 },
            backFootTarget: { x: -17 - rushStride, y: -2 },
            frontElbowBend: 1,
            backElbowBend: 1,
            frontKneeBend: -1,
            backKneeBend: -1,
          };
        }
        if (pulse === 1) {
          // Pulse 2: fierce body-driving cross
          return {
            hipX: 14,
            hipY: -56,
            shoulderX: 28,
            shoulderY: -93,
            headOffsetX: 7,
            headOffsetY: -19,
            frontHandTarget: { x: 10, y: -98 },
            backHandTarget: { x: 82, y: -96 },
            frontFootTarget: { x: 20 - rushStride, y: -3 },
            backFootTarget: { x: -15 + rushStride, y: -3 },
            frontElbowBend: 1,
            backElbowBend: 1,
            frontKneeBend: -1,
            backKneeBend: -1,
          };
        }
        // Pulse 3: massive full-body Final Haymaker!
        return {
          hipX: lerp(8, 17, ext),
          hipY: -56,
          shoulderX: lerp(14, 33, ext),
          shoulderY: -92,
          headOffsetX: 8,
          headOffsetY: -18,
          frontHandTarget: { x: -6, y: -99 },
          backHandTarget: {
            x: lerp(24, 88, ext),
            y: lerp(-88, -110, ext),
          },
          frontFootTarget: { x: 27, y: 0 },
          backFootTarget: { x: -15, y: 0 },
          frontElbowBend: 1,
          backElbowBend: 1,
          frontKneeBend: -1,
          backKneeBend: -1,
        };
      }

      case 'cyber_shot': {
        const recoil = elapsed >= spec.startupMs ? -6 * ext : 0;
        return {
          hipX: -2 + recoil * 0.5,
          hipY: -61,
          shoulderX: 6 + recoil,
          shoulderY: -99,
          headOffsetX: 4,
          headOffsetY: -20,
          frontHandTarget: {
            x: lerp(26, 56, Math.max(windup, ext)) + recoil,
            y: -103,
          },
          backHandTarget: {
            x: lerp(14, 34, Math.max(windup, ext)) + recoil,
            y: -101,
          },
          frontFootTarget: { x: 19, y: 0 },
          backFootTarget: { x: -17, y: 0 },
          frontElbowBend: 1,
          backElbowBend: 1,
          frontKneeBend: -1,
          backKneeBend: -1,
        };
      }
    }
  }
}

function isRightStickHitSector(sector: RightStickSector): boolean {
  return (
    sector === 'uppercut' ||
    sector === 'hook' ||
    sector === 'elbow' ||
    sector === 'straight_punch' ||
    sector === 'body_shot' ||
    sector === 'low_punch'
  );
}

function hasAttackIntent(input: InputState): boolean {
  return (
    input.punchJustPressed ||
    input.kickJustPressed ||
    input.specialJustPressed ||
    (input.grappleTaps ?? 0) > 0 ||
    (input.rightStickAttack ?? null) !== null
  );
}

function isChainableAttack(kind: AttackKind): boolean {
  return (
    kind === 'jab' ||
    kind === 'elbow' ||
    kind === 'body_shot' ||
    kind === 'low_punch' ||
    kind === 'lower_kick' ||
    kind === 'leg_kick' ||
    kind === 'stomp'
  );
}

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

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function moveToward(current: number, target: number, maxDelta: number): number {
  if (Math.abs(target - current) <= maxDelta) {
    return target;
  }
  return current + Math.sign(target - current) * maxDelta;
}
