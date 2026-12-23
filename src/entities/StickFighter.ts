import type Phaser from 'phaser';
import type {
  ActiveHobbles,
  AimZone,
  AttackBox,
  AttackKind,
  AvatarAppearance,
  CombatPath,
  FighterAction,
  HobbleKind,
  HurtBox,
  InputState,
  SkillStats,
  StageConfig,
} from '../types';
import {
  MAX_COMBAT_POINTS,
  SPECIAL_COST,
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
}

export interface HitResult {
  landed: boolean;
  blocked: boolean;
  autoBlocked: boolean;
  stunned: boolean;
  hobbleApplied: HobbleKind | null;
  damageDealt: number;
}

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
  queuedCross: boolean;
  pulseIndex: number;
}

const WALK_SPEED = 340;
const AIR_ACCEL = 1950;
const MAX_AIR_SPEED = 350;
const JUMP_VY = -660;
const GRAVITY = 1750;
const GROUND_FRICTION = 2400;
const HITSTUN_AIR_DRAG = 260;

const DODGE_SPEED = 480;
const DODGE_DURATION_MS = 245;
const DODGE_IFRAMES_MS = 220;
const DODGE_STAMINA_COST = 20;
const GHOST_MAX_AGE_MS = 220;

const SPECIAL_RUSH_SPEED = 420;
const SPECIAL_PULSE_2_START_MS = 195;
const SPECIAL_PULSE_3_START_MS = 315;
const FRUSTRATED_DURATION_MS = 680;
const STUNNED_DURATION_MS = 1100;
const STUN_DECAY_PER_SEC = 18;

const LIMP_DURATION_MS = 4200;
const ARM_HURT_DURATION_MS = 3600;
const SLOW_REACT_DURATION_MS = 3600;

const STANDING_HEIGHT = 135;
const CROUCH_HEIGHT = 75;
const HURTBOX_HALF_WIDTH = 22;
const CROUCH_HURTBOX_HALF_WIDTH = 24;
const HEAD_RADIUS = 15;

const UPPER_ARM_LEN = 25;
const FOREARM_LEN = 25;
const THIGH_LEN = 28;
const SHIN_LEN = 28;

const ATTACK_SPECS: Record<AttackKind, AttackSpec> = {
  jab: {
    kind: 'jab',
    aimZone: 'mid',
    startupMs: 55,
    activeMs: 75,
    recoveryMs: 115,
    damage: 6,
    knockbackX: 170,
    knockbackY: 0,
    hitstunMs: 220,
    startOffset: -6,
    reach: 72,
    boxTopOffset: 110,
    boxHeight: 50,
    lungeVx: 75,
    staminaCost: 4,
    lowProfile: false,
    stunDamage: 18,
  },
  cross: {
    kind: 'cross',
    aimZone: 'mid',
    startupMs: 75,
    activeMs: 90,
    recoveryMs: 165,
    damage: 9,
    knockbackX: 285,
    knockbackY: -55,
    hitstunMs: 295,
    startOffset: -6,
    reach: 82,
    boxTopOffset: 112,
    boxHeight: 52,
    lungeVx: 150,
    staminaCost: 6,
    lowProfile: false,
    stunDamage: 24,
  },
  uppercut: {
    kind: 'uppercut',
    aimZone: 'high',
    startupMs: 80,
    activeMs: 95,
    recoveryMs: 210,
    damage: 13,
    knockbackX: 180,
    knockbackY: -460,
    hitstunMs: 430,
    startOffset: -8,
    reach: 68,
    boxTopOffset: 145,
    boxHeight: 58,
    lungeVx: 115,
    staminaCost: 9,
    lowProfile: false,
    hobble: 'arm_hurt',
    stunDamage: 34,
  },
  front_kick: {
    kind: 'front_kick',
    aimZone: 'mid',
    startupMs: 85,
    activeMs: 95,
    recoveryMs: 175,
    damage: 10,
    knockbackX: 365,
    knockbackY: -65,
    hitstunMs: 305,
    startOffset: -4,
    reach: 98,
    boxTopOffset: 100,
    boxHeight: 46,
    lungeVx: 95,
    staminaCost: 7,
    lowProfile: false,
    stunDamage: 25,
  },
  high_kick: {
    kind: 'high_kick',
    aimZone: 'high',
    startupMs: 105,
    activeMs: 100,
    recoveryMs: 210,
    damage: 14,
    knockbackX: 435,
    knockbackY: -170,
    hitstunMs: 375,
    startOffset: -4,
    reach: 95,
    boxTopOffset: 138,
    boxHeight: 50,
    lungeVx: 110,
    staminaCost: 9,
    lowProfile: false,
    hobble: 'arm_hurt',
    stunDamage: 34,
  },
  low_sweep: {
    kind: 'low_sweep',
    aimZone: 'low',
    startupMs: 90,
    activeMs: 100,
    recoveryMs: 210,
    damage: 10,
    knockbackX: 150,
    knockbackY: -255,
    hitstunMs: 500,
    startOffset: -6,
    reach: 92,
    boxTopOffset: 38,
    boxHeight: 36,
    lungeVx: 125,
    staminaCost: 8,
    lowProfile: true,
    hobble: 'limp',
    stunDamage: 24,
  },
  air_kick: {
    kind: 'air_kick',
    aimZone: 'mid',
    startupMs: 60,
    activeMs: 170,
    recoveryMs: 130,
    damage: 12,
    knockbackX: 350,
    knockbackY: -135,
    hitstunMs: 335,
    startOffset: -10,
    reach: 88,
    boxTopOffset: 88,
    boxHeight: 50,
    lungeVx: 0,
    staminaCost: 7,
    lowProfile: false,
    stunDamage: 28,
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

    this.baseMaxHp = options.maxHp ?? 100;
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

    // 1. Special Move (Cyber Gun energy beam or Haymaker Rush)
    if (this.isGrounded && input.specialJustPressed && this.canUseSpecial()) {
      this.startSpecial();
      this.integratePhysics(dt);
      this.render();
      return;
    }

    // 2. Evasive dodge / weave
    if (this.isGrounded && input.dodgeJustPressed && this.stamina >= DODGE_STAMINA_COST) {
      this.startDodge(input);
      this.integratePhysics(dt);
      this.render();
      return;
    }

    // 3. Stage 1 street-fighting attacks
    const triggeredAttack = this.selectTriggeredAttack(input);
    if (triggeredAttack !== null) {
      this.startAttack(triggeredAttack);
      this.integratePhysics(dt);
      this.render();
      return;
    }

    // 4. Jump launch
    if (this.isGrounded && input.jumpJustPressed) {
      this.vy = this.getEffectiveJumpVy();
      this.isGrounded = false;
      this.airAttackUsed = false;
      this.isCrouching = false;
      this.isBlocking = false;
      if (Math.abs(input.moveX) > 0.12) {
        this.vx = clamp(input.moveX, -1, 1) * this.getEffectiveWalkSpeed() * 0.96;
      }
      this.action = 'jump';
      this.integratePhysics(dt);
      this.render();
      return;
    }

    // 5. Tight cross-arm block (standing or crouching)
    if (this.isGrounded && input.blockHeld && this.stamina >= 4) {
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

    // 6. Grounded crouch / walk / idle vs airborne drift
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
    this.comboResetTimerMs = 1900;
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

  public receiveHit(attack: AttackBox, attackerX: number): HitResult {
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
    if (canGuard) {
      const chipDamage = Math.max(1, Math.round(attack.damage * resistMult * 0.2));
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
      const mitigatedDamage = Math.max(1, Math.round(attack.damage * resistMult * 0.15));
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

    if (attack.kind === 'low_sweep') {
      this.action = 'knockdown';
      this.isCrouching = false;
      this.stateTimerMs = Math.max(520, attack.hitstunMs);
      this.vy = Math.min(this.vy, -255);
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
      kind === 'uppercut' ||
      kind === 'special_rush';
    const armHurtMult = isPunch && this.hobbles.armHurtMs > 0 ? 0.75 : 1;
    return Math.max(1, Math.round(baseDamage * strengthMult * armHurtMult));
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
    if (this.hitFlashMs > 0) {
      this.hitFlashMs = Math.max(0, this.hitFlashMs - dtMs);
    }
    if (this.blockFlashMs > 0) {
      this.blockFlashMs = Math.max(0, this.blockFlashMs - dtMs);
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

  private selectTriggeredAttack(input: InputState): AttackKind | null {
    if (!this.isGrounded) {
      if (!this.airAttackUsed && (input.punchJustPressed || input.kickJustPressed)) {
        return 'air_kick';
      }
      return null;
    }

    if (input.punchJustPressed) {
      if (input.aimY < -0.4 || (this.crouchRiseTimerMs > 0 && !input.crouchHeld)) {
        return 'uppercut';
      }
      if (this.jabChainWindowMs > 0) {
        return 'cross';
      }
      return 'jab';
    }

    if (input.kickJustPressed) {
      if (input.crouchHeld || input.aimY > 0.4) {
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
      queuedCross: false,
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
      this.vx = this.facing * 295;
      this.vy = Math.min(this.vy, 70);
    } else {
      this.vx = this.facing * spec.lungeVx;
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
      queuedCross: false,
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
    const spec = ATTACK_SPECS[this.currentAttack.kind];
    const recoveryMs = this.getEffectiveRecoveryMs(spec);
    const totalMs = spec.startupMs + spec.activeMs + recoveryMs;

    // Buffer Jab -> Cross 1-2 street combo chain
    if (this.currentAttack.kind === 'jab' && input.punchJustPressed && this.currentAttack.elapsedMs > 30) {
      this.currentAttack.queuedCross = true;
    }

    // Allow dodge-canceling late attack recovery if player has stamina
    if (
      this.isGrounded &&
      input.dodgeJustPressed &&
      this.stamina >= DODGE_STAMINA_COST &&
      this.currentAttack.elapsedMs >= spec.startupMs + spec.activeMs + 20
    ) {
      this.startDodge(input);
      this.integratePhysics(dt);
      return;
    }

    // Execute buffered Jab -> Cross transition smoothly right after active frames
    if (
      this.currentAttack.kind === 'jab' &&
      this.currentAttack.queuedCross &&
      this.currentAttack.elapsedMs >= spec.startupMs + spec.activeMs + 25
    ) {
      this.startAttack('cross');
      this.integratePhysics(dt);
      return;
    }

    if (this.isGrounded) {
      const friction =
        this.currentAttack.elapsedMs < spec.startupMs + spec.activeMs
          ? GROUND_FRICTION * 0.42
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

        if (wasAirborne && this.action === 'attack' && this.currentAttack?.kind === 'air_kick') {
          this.currentAttack = null;
          this.action = 'idle';
          this.vx *= 0.4;
        } else if (wasAirborne && (this.action === 'jump' || this.action === 'fall')) {
          this.action = 'idle';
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

    const boilSeed = SketchGraphics.getBoilSeed(this.currentTimeMs, 9) + this.fighterSeedOffset;

    // 1. Elliptical cross-hatched ink ground shadow at effective floorY beneath fighter
    this.drawGroundShadow(g, boilSeed);

    // 2. Translucent sketched ink afterimage ghosts during dodge / Haymaker Rush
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
          boilSeed + 19.7 * (i + 1),
          ghostAlpha,
          true,
        );
      }
    }

    // 3. Main articulated stick fighter skeleton
    const pose = this.computeWorldPose();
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
      boilSeed,
      mainAlpha,
      false,
    );

    // 4. Motion swooshes, speed streaks, hobbles, stunned stars, frustrated gun toss & special VFX
    this.drawCombatAccents(g, pose, boilSeed);
  }

  private drawGroundShadow(g: Phaser.GameObjects.Graphics, seed: number): void {
    const floorY = this.getEffectiveFloorY();
    const heightAboveFloor = Math.max(0, floorY - this.y);
    const scale = Math.max(0.3, 1 / (1 + heightAboveFloor / 175));

    const widePoseFactor =
      this.action === 'ko' || this.action === 'knockdown' ? 1.48 : 1;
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

    // 9. Attack & Special Motion Swooshes / Beams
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
          this.x + f * 30,
          this.y - 98,
          40,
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
          this.x + f * 28,
          this.y - 96,
          52,
          mirrorAngle(-0.56, f),
          mirrorAngle(0.45, f),
          this.accentColor,
          3.2,
          seed + 5,
          alpha,
        );
        break;
      }
      case 'uppercut': {
        SketchGraphics.sketchArc(
          g,
          this.x + f * 10,
          this.y - 92,
          54,
          mirrorAngle(0.62, f),
          mirrorAngle(-1.22, f),
          this.accentColor,
          3.5,
          seed + 9,
          alpha,
        );
        break;
      }
      case 'front_kick': {
        SketchGraphics.sketchArc(
          g,
          this.x + f * 32,
          this.y - 80,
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
          this.y - 78,
          74,
          mirrorAngle(0.55, f),
          mirrorAngle(-0.88, f),
          this.accentColor,
          3.6,
          seed + 17,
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
      case 'air_kick': {
        SketchGraphics.sketchArc(
          g,
          this.x + f * 24,
          this.y - 62,
          58,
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
          this.y - 78,
          this.x + f * 18,
          this.y - 66,
          this.accentColor,
          2.0,
          seed + 27,
          alpha * 0.7,
          false,
        );
        break;
      }
      case 'special_rush': {
        const pulse = this.currentAttack?.pulseIndex ?? 0;
        // Dramatic multi-arc Haymaker Rush ink trails + forward wind streaks
        SketchGraphics.sketchArc(
          g,
          this.x + f * 34,
          this.y - 96,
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
          this.y - 88,
          44 + pulse * 6,
          mirrorAngle(0.62, f),
          mirrorAngle(-0.72, f),
          0xd97706,
          2.8,
          seed + 35 + pulse * 5,
          alpha * 0.85,
        );
        for (let i = 0; i < 3; i++) {
          const sy = this.y - 112 + i * 24;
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
   * using 2-segment analytic IK so limbs preserve crisp anatomical proportions, then mirrors to world space.
   */
  private computeWorldPose(): SkeletonJoints {
    const t = this.currentTimeMs * 0.001;
    let hipX = 0;
    let hipY = -53;
    let shoulderX = 3;
    let shoulderY = -97;
    let headOffsetX = 2;
    let headOffsetY = -22;

    const armJitter =
      this.hobbles.armHurtMs > 0 ? Math.sin(this.currentTimeMs * 0.045) * 2.2 : 0;

    let frontHandTarget: Vec2 = { x: 25, y: -98 + armJitter };
    let backHandTarget: Vec2 = { x: 10, y: -104 };
    let frontFootTarget: Vec2 = { x: 16, y: 0 };
    let backFootTarget: Vec2 = { x: -16, y: 0 };

    // Positive elbowBend = natural downward/backward elbow; negative kneeBend = natural forward knee
    let frontElbowBend: 1 | -1 = 1;
    let backElbowBend: 1 | -1 = 1;
    let frontKneeBend: 1 | -1 = -1;
    let backKneeBend: 1 | -1 = -1;

    switch (this.action) {
      case 'idle': {
        const bounce = Math.sin(t * 6.4 + this.fighterSeedOffset) * 2.4;
        const sway = Math.cos(t * 3.2 + this.fighterSeedOffset) * 1.6;
        const limpDip = this.hobbles.limpMs > 0 ? 3.5 : 0;
        hipX = sway;
        hipY = -52 + bounce + limpDip;
        shoulderX = 4 + sway * 1.1;
        shoulderY = -96 + bounce * 1.15 + limpDip;
        frontHandTarget = { x: 26 + sway, y: -99 + bounce * 1.3 + armJitter + limpDip };
        backHandTarget = { x: 11 + sway, y: -105 + bounce * 1.1 + limpDip };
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
          ? Math.max(0, rawSin) * 7.8 + 1.5
          : Math.abs(rawSin) * 3.2;

        hipX = localDir * 2;
        hipY = -52 + bob;
        shoulderX = localDir * (isLimping ? 11 : 8);
        shoulderY = -95 + bob;
        headOffsetX = localDir * 3;

        frontFootTarget = { x: 4 + stride * 21, y: -liftFront };
        backFootTarget = { x: -4 - stride * 21, y: -liftBack };
        frontHandTarget = { x: 24 - stride * 6 + localDir * 3, y: -97 + bob + armJitter };
        backHandTarget = { x: 10 + stride * 6 + localDir * 2, y: -103 + bob };
        break;
      }

      case 'crouch': {
        const breathe = Math.sin(t * 6) * 1.2;
        hipX = -3;
        hipY = -28 + breathe;
        shoulderX = 8;
        shoulderY = -48 + breathe;
        headOffsetX = 5;
        headOffsetY = -14;
        frontFootTarget = { x: 21, y: 0 };
        backFootTarget = { x: -18, y: 0 };
        frontHandTarget = { x: 27, y: -52 + breathe };
        backHandTarget = { x: 14, y: -56 + breathe };
        break;
      }

      case 'block': {
        const recoil = this.blockFlashMs > 0 ? -4 : 0;
        if (this.isCrouching) {
          hipX = -4 + recoil;
          hipY = -29;
          shoulderX = 5 + recoil;
          shoulderY = -50;
          headOffsetX = 3;
          headOffsetY = -14;
          frontFootTarget = { x: 20, y: 0 };
          backFootTarget = { x: -19, y: 0 };
          frontHandTarget = { x: 20 + recoil, y: -62 };
          backHandTarget = { x: 16 + recoil, y: -55 };
        } else {
          hipX = -2 + recoil;
          hipY = -51;
          shoulderX = 2 + recoil;
          shoulderY = -94;
          headOffsetX = 0;
          headOffsetY = -20;
          frontFootTarget = { x: 19, y: 0 };
          backFootTarget = { x: -18, y: 0 };
          frontHandTarget = { x: 19 + recoil, y: -110 };
          backHandTarget = { x: 15 + recoil, y: -102 };
        }
        break;
      }

      case 'jump': {
        hipX = 0;
        hipY = -54;
        shoulderX = 6;
        shoulderY = -97;
        headOffsetX = 3;
        frontFootTarget = { x: 16, y: -14 };
        backFootTarget = { x: -14, y: -8 };
        frontHandTarget = { x: 26, y: -106 };
        backHandTarget = { x: -8, y: -102 };
        break;
      }

      case 'fall': {
        hipX = -1;
        hipY = -54;
        shoulderX = 4;
        shoulderY = -96;
        frontFootTarget = { x: 20, y: -4 };
        backFootTarget = { x: -18, y: -10 };
        frontHandTarget = { x: 24, y: -112 };
        backHandTarget = { x: -16, y: -110 };
        break;
      }

      case 'dodge': {
        const localDodge = this.dodgeDir * this.facing;
        hipX = localDodge * 6;
        hipY = -43;
        shoulderX = localDodge * 19;
        shoulderY = -80;
        headOffsetX = localDodge * 6;
        headOffsetY = -18;
        frontFootTarget = { x: 20 - localDodge * 4, y: 0 };
        backFootTarget = { x: -20 - localDodge * 6, y: -3 };
        frontHandTarget = { x: localDodge > 0 ? 30 : 12, y: -84 };
        backHandTarget = { x: localDodge > 0 ? 8 : -10, y: -88 };
        break;
      }

      case 'stunned': {
        const wobble = Math.sin(t * 7.4) * 8.5;
        const dip = Math.cos(t * 14.8) * 2.5;
        hipX = -wobble * 0.35;
        hipY = -47 + dip;
        shoulderX = wobble;
        shoulderY = -89 + dip;
        headOffsetX = wobble * 0.48;
        headOffsetY = -20;
        frontFootTarget = { x: 15, y: 0 };
        backFootTarget = { x: -15, y: 0 };
        frontHandTarget = { x: 14 + wobble * 0.7, y: -64 };
        backHandTarget = { x: -12 + wobble * 0.6, y: -66 };
        break;
      }

      case 'frustrated': {
        const progress = clamp(1 - this.stateTimerMs / FRUSTRATED_DURATION_MS, 0, 1);
        if (progress < 0.52) {
          const shake = Math.sin(progress * Math.PI * 14) * 9;
          hipX = -2;
          hipY = -51;
          shoulderX = -5;
          shoulderY = -95;
          headOffsetX = -3;
          headOffsetY = -21;
          frontHandTarget = { x: 26, y: -112 + shake };
          backHandTarget = { x: -12, y: -114 - shake * 0.5 };
          frontFootTarget = { x: 17, y: 0 };
          backFootTarget = { x: -16, y: 0 };
        } else {
          // Whip arm down-forward to hurl the unusable cyber gun onto the floor!
          const slam = clamp((progress - 0.52) / 0.3, 0, 1);
          hipX = lerp(-2, 7, slam);
          hipY = -49;
          shoulderX = lerp(-5, 16, slam);
          shoulderY = -91;
          headOffsetX = 4;
          headOffsetY = -20;
          frontHandTarget = {
            x: lerp(26, 36, slam),
            y: lerp(-112, -56, slam),
          };
          backHandTarget = { x: -14, y: -104 };
          frontFootTarget = { x: 21, y: 0 };
          backFootTarget = { x: -17, y: 0 };
        }
        break;
      }

      case 'hitstun': {
        const snap = this.hitFlashMs > 0 ? 1 : 0.65;
        hipX = -3 * snap;
        hipY = -50;
        shoulderX = -13 * snap;
        shoulderY = -92;
        headOffsetX = -8 * snap;
        headOffsetY = -20;
        frontFootTarget = { x: 18, y: this.isGrounded ? 0 : -6 };
        backFootTarget = { x: -14, y: this.isGrounded ? 0 : -10 };
        frontHandTarget = { x: 14, y: -112 };
        backHandTarget = { x: -24, y: -106 };
        break;
      }

      case 'knockdown': {
        const gettingUp = this.isGrounded && this.stateTimerMs < 180;
        if (gettingUp) {
          const rise = 1 - this.stateTimerMs / 180;
          hipX = -4;
          hipY = lerp(-14, -42, rise);
          shoulderX = lerp(-16, 4, rise);
          shoulderY = lerp(-24, -76, rise);
          headOffsetX = 2;
          headOffsetY = -17;
          frontFootTarget = { x: 18, y: 0 };
          backFootTarget = { x: -12, y: 0 };
          frontHandTarget = { x: 14, y: lerp(-4, -78, rise) };
          backHandTarget = { x: -8, y: lerp(-12, -82, rise) };
        } else {
          hipX = -4;
          hipY = -15;
          shoulderX = -28;
          shoulderY = -22;
          headOffsetX = -15;
          headOffsetY = -6;
          frontFootTarget = { x: 24, y: this.isGrounded ? -3 : -14 };
          backFootTarget = { x: 14, y: this.isGrounded ? -2 : -22 };
          frontHandTarget = { x: -14, y: -4 };
          backHandTarget = { x: -38, y: -6 };
        }
        break;
      }

      case 'ko': {
        if (!this.isGrounded) {
          hipX = -2;
          hipY = -36;
          shoulderX = -24;
          shoulderY = -52;
          headOffsetX = -15;
          headOffsetY = -10;
          frontFootTarget = { x: 24, y: -16 };
          backFootTarget = { x: 10, y: -24 };
          frontHandTarget = { x: -10, y: -72 };
          backHandTarget = { x: -38, y: -66 };
        } else {
          hipX = 2;
          hipY = -8;
          shoulderX = -32;
          shoulderY = -10;
          headOffsetX = -17;
          headOffsetY = -4;
          frontFootTarget = { x: 38, y: -3 };
          backFootTarget = { x: 26, y: -2 };
          frontHandTarget = { x: -18, y: -2 };
          backHandTarget = { x: -46, y: -3 };
          frontKneeBend = 1;
        }
        break;
      }

      case 'victory': {
        const pump = Math.sin(t * 9.5) * 7;
        hipX = 0;
        hipY = -54;
        shoulderX = 2;
        shoulderY = -99;
        headOffsetX = 2;
        headOffsetY = -22;
        frontFootTarget = { x: 18, y: 0 };
        backFootTarget = { x: -18, y: 0 };
        frontHandTarget = { x: 16, y: -140 + pump };
        backHandTarget = { x: -14, y: -136 - pump };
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

    const hip: Vec2 = { x: hipX, y: hipY };
    const shoulder: Vec2 = { x: shoulderX, y: shoulderY };
    const neck: Vec2 = {
      x: shoulderX + headOffsetX * 0.36,
      y: shoulderY + headOffsetY * 0.36,
    };
    const head: Vec2 = {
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

    const toWorld = (pt: Vec2): Vec2 => ({
      x: this.x + pt.x * this.facing,
      y: this.y + pt.y,
    });

    return {
      head: toWorld(head),
      neck: toWorld(neck),
      shoulder: toWorld(shoulder),
      hip: toWorld(hip),
      frontElbow: toWorld(frontArm.joint),
      frontHand: toWorld(frontArm.end),
      backElbow: toWorld(backArm.joint),
      backHand: toWorld(backArm.end),
      frontKnee: toWorld(frontLeg.joint),
      frontFoot: toWorld(frontLeg.end),
      backKnee: toWorld(backLeg.joint),
      backFoot: toWorld(backLeg.end),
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
          hipY: -52,
          shoulderX: lerp(4, 18, ext) - windup * 5,
          shoulderY: -96,
          headOffsetX: 3,
          headOffsetY: -21,
          frontHandTarget: {
            x: lerp(22 - windup * 10, 68, ext),
            y: lerp(-98, -100, ext),
          },
          backHandTarget: { x: 8, y: -104 },
          frontFootTarget: { x: lerp(17, 23, ext), y: 0 },
          backFootTarget: { x: -17, y: 0 },
          frontElbowBend: 1,
          backElbowBend: 1,
          frontKneeBend: -1,
          backKneeBend: -1,
        };
      }

      case 'cross': {
        return {
          hipX: lerp(0, 11, ext) - windup * 5,
          hipY: -50,
          shoulderX: lerp(4, 26, ext) - windup * 8,
          shoulderY: -94,
          headOffsetX: 5,
          headOffsetY: -20,
          frontHandTarget: { x: lerp(22, 8, ext), y: -98 },
          backHandTarget: {
            x: lerp(6 - windup * 16, 76, ext),
            y: lerp(-102, -98, ext),
          },
          frontFootTarget: { x: lerp(18, 27, ext), y: 0 },
          backFootTarget: { x: -19, y: 0 },
          frontElbowBend: 1,
          backElbowBend: 1,
          frontKneeBend: -1,
          backKneeBend: -1,
        };
      }

      case 'uppercut': {
        const crouchCoil = windup * 16;
        return {
          hipX: lerp(-2, 10, ext),
          hipY: -52 + crouchCoil - ext * 5,
          shoulderX: lerp(4, 17, ext) - windup * 6,
          shoulderY: -95 + crouchCoil - ext * 7,
          headOffsetX: 3,
          headOffsetY: -21,
          frontHandTarget: {
            x: lerp(18, 52, ext),
            y: lerp(-72 + crouchCoil, -142, ext),
          },
          backHandTarget: { x: 8, y: -100 + crouchCoil * 0.6 },
          frontFootTarget: { x: 22, y: 0 },
          backFootTarget: { x: -18, y: 0 },
          frontElbowBend: 1,
          backElbowBend: 1,
          frontKneeBend: -1,
          backKneeBend: -1,
        };
      }

      case 'front_kick': {
        const chamber = windup;
        return {
          hipX: lerp(0, 26, ext),
          hipY: -53,
          shoulderX: lerp(3, 6, ext),
          shoulderY: -95,
          headOffsetX: 0,
          headOffsetY: -21,
          frontHandTarget: { x: 24, y: -98 },
          backHandTarget: { x: -6, y: -102 },
          frontFootTarget: {
            x: chamber > 0 ? lerp(16, 22, chamber) : lerp(22, 82, ext),
            y: chamber > 0 ? lerp(0, -34, chamber) : lerp(-10, -80, ext),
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
          hipX: lerp(0, 26, ext),
          hipY: -55,
          shoulderX: lerp(3, -2, ext),
          shoulderY: -93,
          headOffsetX: -2,
          headOffsetY: -20,
          frontHandTarget: { x: 22, y: -96 },
          backHandTarget: { x: -14, y: -98 },
          frontFootTarget: {
            x: chamber > 0 ? lerp(16, 24, chamber) : lerp(22, 76, ext),
            y: chamber > 0 ? lerp(0, -44, chamber) : lerp(-14, -114, ext),
          },
          backFootTarget: { x: lerp(-14, 4, ext), y: 0 },
          frontElbowBend: 1,
          backElbowBend: 1,
          frontKneeBend: -1,
          backKneeBend: -1,
        };
      }

      case 'low_sweep': {
        return {
          hipX: lerp(-2, 24, ext),
          hipY: -24,
          shoulderX: lerp(4, -4, ext),
          shoulderY: -46,
          headOffsetX: 2,
          headOffsetY: -14,
          frontHandTarget: { x: 8, y: -6 },
          backHandTarget: { x: -16, y: -44 },
          frontFootTarget: {
            x: windup > 0 ? lerp(18, -8, windup) : lerp(18, 80, ext),
            y: -5,
          },
          backFootTarget: { x: lerp(-16, -2, ext), y: 0 },
          frontElbowBend: 1,
          backElbowBend: 1,
          frontKneeBend: -1,
          backKneeBend: -1,
        };
      }

      case 'air_kick': {
        return {
          hipX: lerp(0, 18, ext),
          hipY: -52,
          shoulderX: lerp(4, -18, ext),
          shoulderY: lerp(-96, -74, ext),
          headOffsetX: -8 * ext,
          headOffsetY: -18,
          frontHandTarget: { x: lerp(24, 6, ext), y: -88 },
          backHandTarget: { x: lerp(-8, -32, ext), y: -86 },
          frontFootTarget: {
            x: lerp(18, 74, ext),
            y: lerp(-14, -56, ext),
          },
          backFootTarget: {
            x: lerp(-14, 42, ext),
            y: lerp(-10, -44, ext),
          },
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
            hipY: -48,
            shoulderX: lerp(6, 26, ext) - windup * 10,
            shoulderY: -90,
            headOffsetX: 6,
            headOffsetY: -19,
            frontHandTarget: { x: lerp(16, 74, ext), y: -96 },
            backHandTarget: { x: -8, y: -100 },
            frontFootTarget: { x: 18 + rushStride, y: -4 },
            backFootTarget: { x: -18 - rushStride, y: -2 },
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
            hipY: -47,
            shoulderX: 28,
            shoulderY: -88,
            headOffsetX: 7,
            headOffsetY: -19,
            frontHandTarget: { x: 10, y: -95 },
            backHandTarget: { x: 78, y: -92 },
            frontFootTarget: { x: 20 - rushStride, y: -3 },
            backFootTarget: { x: -16 + rushStride, y: -3 },
            frontElbowBend: 1,
            backElbowBend: 1,
            frontKneeBend: -1,
            backKneeBend: -1,
          };
        }
        // Pulse 3: massive full-body Final Haymaker!
        return {
          hipX: lerp(8, 18, ext),
          hipY: -46,
          shoulderX: lerp(14, 34, ext),
          shoulderY: -87,
          headOffsetX: 8,
          headOffsetY: -18,
          frontHandTarget: { x: -6, y: -96 },
          backHandTarget: {
            x: lerp(24, 84, ext),
            y: lerp(-84, -108, ext),
          },
          frontFootTarget: { x: 28, y: 0 },
          backFootTarget: { x: -22, y: 0 },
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
          hipY: -52,
          shoulderX: 6 + recoil,
          shoulderY: -96,
          headOffsetX: 4,
          headOffsetY: -21,
          frontHandTarget: {
            x: lerp(24, 52, Math.max(windup, ext)) + recoil,
            y: -101,
          },
          backHandTarget: {
            x: lerp(12, 30, Math.max(windup, ext)) + recoil,
            y: -99,
          },
          frontFootTarget: { x: 19, y: 0 },
          backFootTarget: { x: -18, y: 0 },
          frontElbowBend: 1,
          backElbowBend: 1,
          frontKneeBend: -1,
          backKneeBend: -1,
        };
      }
    }
  }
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
