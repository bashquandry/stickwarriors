import type {
  ActiveHobbles,
  AttackBox,
  AttackKind,
  AimSpot,
  FighterAction,
  FightingStyle,
  GrappleMove,
  HobbleKind,
  HurtBox,
  InputState,
  MoveLock,
  RightStickSector,
  SkillStats,
  StageConfig,
  Stumble,
} from '../types';
import {
  MAX_COMBAT_POINTS,
  SPECIAL_COST,
  BLOCK_DAMAGE_TAKEN,
  GUARD,
  HURT_LIMB_DAMAGE,
  OFF_BALANCE_DAMAGE,
  PERFECT_BLOCK,
  BASE_MAX_HP,
  GRAPPLE_MOVES,
  STAT_EFFECTS,
  emptyStats,
} from '../data/gameDesign';
import { knownGrapple, knownStrike } from '../data/career';
import { BASIC_STRIKES, STYLES, type StrikeSlot, type StyleSpec } from '../data/styles';
import { aimSpotOf, SPOTS } from './input';
import { ATTACK_SPECS, type AttackSpec } from './attackSpecs';
import { clamp, lerp, moveToward } from './math';
import { varyAttack } from './moveVariety';

export interface FighterOptions {
  id: string;
  name: string;
  team: number;
  startX: number;
  facing: 1 | -1;
  maxHp?: number;
  style?: FightingStyle;
  stats?: SkillStats;
  /** Lets well-timed manual blocks take the attacker down. Off for the AI, whose timing would be unfair. */
  canPerfectBlock?: boolean;
  /** Moves this fighter hasn't learned. Pressing for one gives the nearest move they have. */
  locked?: ReadonlySet<MoveLock>;
}

/** Draws the fading copies a fast move leaves behind. */
export interface AfterimageListener {
  clear(): void;
  age(dtMs: number): void;
  /** Copies the fighter's pose, shifted by (dx, dy), dropping the oldest copies beyond `keep`. */
  add(dx: number, dy: number, ageMs: number, keep?: number): void;
}

export interface HitResult {
  landed: boolean;
  blocked: boolean;
  autoBlocked: boolean;
  /** The hit wore the guard out, leaving the fighter open. */
  guardBroken?: boolean;
  stunned: boolean;
  hobbleApplied: HobbleKind | null;
  damageDealt: number;
  /** The fighter was rooted, so the hit hurt but didn't stop its strike. */
  stoodFirm?: boolean;
  /** The block hurt the arm that threw the punch. */
  numbedAttacker?: boolean;
  /** The fighter was off balance, so the hit hurt more. */
  wasOffBalance?: boolean;
}

/** A strike or grapple move arriving at a fighter. */
export type IncomingHit = Omit<AttackBox, 'kind'> & {
  kind: AttackKind | GrappleMove;
  /** Hurts a pinned fighter without letting them out of the pin. */
  pinned?: boolean;
};

interface ActiveAttackState {
  kind: AttackKind;
  elapsedMs: number;
  connected: boolean;
  /** Hits already past, for moves that land several. */
  hitIndex: number;
  /** Follows another kick without the foot touching the ground. */
  fromRaisedLeg?: boolean;
  /** Set while the strike is part of an auto combo. */
  combo?: AutoComboState;
}

interface AutoComboState {
  /** Which of the combo's moves is playing. */
  move: number;
  /** The current move has hit someone who wasn't blocking. */
  landed: boolean;
  /** Blocked or missed, so nothing follows. */
  stopped: boolean;
}

/** How long a remembered attack press stays valid once the fighter is free to move. */
const INPUT_BUFFER_MS = 250;

const COMBO_RESET_MS = 1900;
const WALK_SPEED = 340;
const AIR_ACCEL = 1950;
const MAX_AIR_SPEED = 365;
/** An attack pressed right after jumping waits this long, so it comes out above the ground. */
const AIR_ATTACK_WAIT_MS = 110;
/** Air attacks steer toward opponents no further away than this. */
const AIR_STEER_RANGE_PX = 330;
/** A jump pressed this soon after a strike turns it into an air attack. */
const JUMP_CANCEL_MS = 100;
/** How long a jump pressed while busy is remembered. */
const JUMP_BUFFER_MS = 170;
const JUMP_VY = -660;
const JUMP_FORWARD_VX = 365;
const GRAVITY = 1750;
const GROUND_FRICTION = 2400;
const HITSTUN_AIR_DRAG = 260;

const DODGE_SPEED = 480;
const DODGE_DURATION_MS = 245;
const DODGE_IFRAMES_MS = 220;
const DODGE_STAMINA_COST = 20;
/** How far back the stick must go to dodge out of a block, and how far it must return to do it again. */
const BLOCK_DODGE_PULL = { trigger: 0.5, rearm: 0.25 } as const;

/** How fast a boxer's perfect block pulls the puncher forward. */
const PARRY_PULL_SPEED = 90;
/** A slip covers this share of a dodge's ground, which leaves them close enough to counter. */
const SLIP_SPEED = 0.42;
/** Share of a punch's lift that is left in boxing, where fighters stay on the floor. */
const BOXING_LIFT = 0.5;

const BACKFLIP_VY = -600;
const BACKFLIP_VX = 355;
export const BACKFLIP_DURATION_MS = 460;
const BACKFLIP_IFRAMES_MS = 270;
const BACKFLIP_CANCEL_AFTER_MS = 160;

const ROLL_SPEED = 455;
export const ROLL_DURATION_MS = 290;
const ROLL_IFRAMES_MS = 245;
const ROLL_STAMINA_COST = 14;

/** A strike this soon after the last one counts as straight after it. */
const FOLLOW_UP_WINDOW_MS = 270;

/** How long the front leg stays up after a quick kick, waiting for the next one. */
const RAISED_LEG_MS = 380;
/** Kicks in a row before the foot has to come down. */
export const MAX_RAISED_KICKS = 4;
/** A rooted fighter is pushed back this much less. */
const ROOTED_KNOCKBACK = 0.5;
/** Hits weaker than this can't interrupt a rooted fighter's strike. */
const ROOTED_BREAK_DAMAGE = 8;
const MAX_MOMENTUM = 3;
/** How long after a flowing move a different one still builds on it. */
const MOMENTUM_WINDOW_MS = 650;
/** Each step of momentum skips this much of the startup and adds this share of damage. */
const MOMENTUM_HEAD_START_MS = 12;
const MOMENTUM_DAMAGE = 0.15;
/** A kick from a raised leg starts this far into its windup. */
const RAISED_LEG_HEAD_START_MS = 16;

/** Speed of the step back that makes room after pulling someone in. */
const PULL_STEP_BACK_SPEED = 240;
/** An auto combo's flying kick leaves the ground this fast. */
const COMBO_HOP_VY = -230;

/** The step in before an auto combo's first strike, which also gives the opponent a warning. */
export const COMBO_LEAD_IN_MS = 110;
const COMBO_STEP_IN_SPEED = 430;
/** Fast enough to stay with an opponent who is being knocked back. */
const COMBO_CHASE_SPEED = 620;
/** How long a guard keeps its shape after the attack it met. */
const GUARD_POSE_HOLD_MS = 240;
/** Extra time spent open after an auto combo is blocked or misses. */
const COMBO_FAIL_MS = 240;
/** What every hit but the last does to the opponent, so the next one can still reach. */
const COMBO_HIT = { knockbackX: 60, hitstunMs: 460, stunDamage: 6 } as const;
const COMBO_FINISHER = { knockbackX: 520, knockbackY: -270, hitstunMs: 700, stunDamage: 0 } as const;
/** Push from the early hits of a move that lands several. */
const EARLY_HIT_KNOCKBACK_X = 70;

const STUNNED_DURATION_MS = 1100;
/** Last part of a knockdown, when the fighter is climbing back up. */
export const GET_UP_MS = 180;
const STUN_DECAY_PER_SEC = 18;

const LIMP_DURATION_MS = 4200;
const ARM_HURT_DURATION_MS = 3600;
const SLOW_REACT_DURATION_MS = 3600;

const STANDING_HEIGHT = 136;
const CROUCH_HEIGHT = 76;
const HURTBOX_HALF_WIDTH = 22;
const CROUCH_HURTBOX_HALF_WIDTH = 24;

/**
 * One fighter's rules: movement, attacks, defense, damage and status effects.
 * Nothing here draws. StickFighter reads this state to draw it.
 */
export class Fighter {
  public readonly id: string;
  public readonly name: string;
  /** Fighters on the same team never strike, grab or target each other. */
  public readonly team: number;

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

  public combatPoints: number;
  public storedSpecials: number;
  public style: FightingStyle;
  public stats: SkillStats;
  public locked: ReadonlySet<MoveLock>;
  public supportY: number | null;
  public hobbles: ActiveHobbles;
  public stunMeter: number;

  public action: FighterAction;
  public isGrounded: boolean;

  private readonly stageConfig: StageConfig;
  private readonly baseMaxHp: number;

  public speedBoostMs = 0;

  public currentTimeMs = 0;
  private opponentX = 0;
  public walkPhase = 0;
  public isCrouching = false;
  private wasCrouching = false;
  private isBlocking = false;
  private airAttackUsed = false;
  private airAttackWaitMs = 0;
  /** A jump pressed while busy, with the direction it was pressed in. */
  private bufferedJump: { moveX: number; msLeft: number } | null = null;
  /** The press that started the current strike, for turning it into an air attack. */
  private attackPress: InputState | null = null;

  public stateTimerMs = 0;
  public dodgeDir: 1 | -1 = 1;
  public dodgeInvulnMs = 0;
  private ghostSampleTimerMs = 0;

  public currentAttack: ActiveAttackState | null = null;
  private followUpFrom: AttackKind | null = null;
  private followUpMs = 0;
  /** How high the current or latest strike hit, if it came from the hit side. */
  private lastHitHeight: 'high' | 'mid' | 'low' | null = null;
  /** Quick kicks since the front foot last touched the ground, and the spot last pressed for one. */
  private raisedKicks = 0;
  private raisedPress: AttackKind | null = null;
  /** Different flowing moves in a row so far, up to MAX_MOMENTUM, for styles that build on them. */
  public momentum = 0;
  private lastFlowMove: AttackKind | null = null;
  private momentumMs = 0;
  private crouchRiseTimerMs = 0;

  private stumbleKind: Stumble | null = null;
  public hitFlashMs = 0;
  public blockFlashMs = 0;
  /** What is left of the guard. Only blocked hits wear it down. See GUARD. */
  public guard: number = GUARD.max;
  private guardRecoverDelayMs = 0;
  /** The attack a block is shaped to meet. Only affects how the fighter is drawn. */
  public guardAgainst: { kind: AttackKind; ageMs: number; leftMs: number } | null = null;
  private blockStunMs = 0;
  private pendingGrab = false;
  private pendingHoldPress: AimSpot | null = null;
  private pendingStruggles = 0;
  /** How much of this fighter's grip on someone is left, from 1 to 0, or null when not holding. */
  public holdGrip: number | null = null;
  /** Style of the fighter holding this one, which decides how. Null outside a hold. */
  public heldBy: FightingStyle | null = null;
  private grabImmuneMs = 0;
  private hasFloorStun = false;
  public grapplePose: {
    move: GrappleMove | null;
    windup: number;
    recovery: number;
    /** Time since the move began, for moves with several hits. */
    elapsedMs: number;
  } = {
    move: null,
    windup: 0,
    recovery: 0,
    elapsedMs: 0,
  };
  private readonly canPerfectBlock: boolean;
  /** How long the current strike has been going. Unlike its elapsedMs, this never waits in the air. */
  public strikeMs = 0;
  private timedStrike: ActiveAttackState | null = null;
  private wasBlockHeld = false;
  private wasBackHeld = false;
  /** The stick was pulled back while blocking, and the dodge hasn't come out yet. */
  private wantsBlockDodge = false;
  private sinceBlockPressMs = Infinity;
  /** The latest block press came long enough after the one before it. */
  private canPressBePerfect = false;
  private bufferedInput: InputState | null = null;
  private bufferedInputMs = 0;
  private staminaRegenDelayMs = 0;
  private comboResetTimerMs = 0;

  /** Where the fighter was before the latest step, so drawing can blend between steps. */
  public prevX: number;
  public prevY: number;
  /** Told about dodge, roll and rush trails, which are only for show. */
  public afterimages: AfterimageListener | null = null;

  private readonly random: () => number;

  constructor(
    stageConfig: StageConfig,
    options: FighterOptions,
    random: () => number = Math.random,
  ) {
    this.random = random;
    this.stageConfig = stageConfig;

    this.id = options.id;
    this.name = options.name;
    this.team = options.team;
    this.canPerfectBlock = options.canPerfectBlock ?? false;

    this.x = options.startX;
    this.y = stageConfig.groundY;
    this.prevX = this.x;
    this.prevY = this.y;
    this.vx = 0;
    this.vy = 0;
    this.facing = options.facing;

    this.baseMaxHp = options.maxHp ?? BASE_MAX_HP;
    this.combatPoints = 0;
    this.storedSpecials = 0;
    this.style = options.style ?? 'street';
    this.stats = options.stats ? { ...options.stats } : emptyStats();
    this.locked = options.locked ?? new Set();
    this.supportY = null;
    this.hobbles = { limpMs: 0, armHurtMs: 0, slowReactMs: 0 };
    this.stunMeter = 0;

    this.maxHp = this.fullHp;
    this.hp = this.maxHp;
    this.maxStamina = 100;
    this.stamina = this.maxStamina;

    this.comboCount = 0;

    this.action = 'idle';
    this.isGrounded = true;
  }

  public get styleSpec(): StyleSpec {
    return STYLES[this.style];
  }

  private get fullHp(): number {
    return Math.round(this.baseMaxHp + this.stats.endurance * STAT_EFFECTS.endurance.maxHpPerPt);
  }

  /** What a press gives this fighter: the style's strike for it, or the nearest one they have learned. */
  public strikeFor(slot: StrikeSlot): AttackKind {
    return knownStrike(this.style, slot, this.locked);
  }

  /** What a choice does while holding an opponent, likewise. */
  public grappleFor(spot: AimSpot): GrappleMove {
    return knownGrapple(this.style, spot, this.locked);
  }

  /**
   * Nothing this fighter knows puts a held opponent on the ground yet, so grabbing a dizzy one pulls
   * them down instead. Without that, a beginner could never use their ground moves.
   */
  public get pullsDownDizzy(): boolean {
    return SPOT_LIST.every((spot) => GRAPPLE_MOVES[this.grappleFor(spot)].floorStunMs === undefined);
  }

  /** The auto combo being played, or null. `isRolling` once a hit has landed and more may follow. */
  public get autoCombo(): { isRolling: boolean; isFinisher: boolean } | null {
    const combo = this.currentAttack?.combo;
    if (!combo) {
      return null;
    }
    return {
      isRolling: !combo.stopped && (combo.move > 0 || combo.landed),
      isFinisher: combo.move === this.styleSpec.autoCombo.moves.length - 1,
    };
  }

  /** Set while a push or pull has this fighter off balance. */
  public get stumble(): Stumble | null {
    return this.action === 'hitstun' ? this.stumbleKind : null;
  }

  /** True between quick kicks, while the front leg waits in the air for the next one. */
  public get isLegRaised(): boolean {
    return (
      this.isGrounded &&
      (this.action === 'idle' || this.action === 'walk') &&
      this.raisedKick !== null
    );
  }

  /** The quick kick the raised leg last threw, while another can still follow it. */
  private get raisedKick(): AttackKind | null {
    const last = this.currentAttack?.kind ?? this.followUpFrom;
    const canFollow = last !== null && this.isRaisedLegKick(last) && this.raisedKicks < MAX_RAISED_KICKS;
    return canFollow ? last : null;
  }

  /** True while a move carries this fighter past others instead of into them. */
  public get isPassingBy(): boolean {
    if (this.action !== 'attack' || this.currentAttack === null) {
      return false;
    }
    const { passSpeed, startupMs, activeMs } = ATTACK_SPECS[this.currentAttack.kind];
    return passSpeed !== undefined && this.currentAttack.elapsedMs < startupMs + activeMs;
  }

  /** Counts a flowing move that follows a different one. Any other strike leaves the momentum to run out. */
  private buildMomentum(kind: AttackKind): void {
    if (!this.styleSpec.flowMoves?.includes(kind)) {
      return;
    }
    const flows = this.lastFlowMove !== null && this.lastFlowMove !== kind;
    this.momentum = flows ? Math.min(MAX_MOMENTUM, this.momentum + 1) : 0;
    this.lastFlowMove = kind;
    this.momentumMs = MOMENTUM_WINDOW_MS;
  }

  /** Sunk into a stance that is hard to move or interrupt. */
  public get isRooted(): boolean {
    const { rootsAtMomentum } = this.styleSpec;
    return rootsAtMomentum !== undefined && this.momentum >= rootsAtMomentum;
  }

  /** Hurts the arm this fighter just punched with. */
  public numbArm(): void {
    this.applyHobble('arm_hurt');
  }

  private loseMomentum(): void {
    this.momentum = 0;
    this.lastFlowMove = null;
    this.momentumMs = 0;
  }

  private momentumFor(kind: AttackKind): number {
    return this.styleSpec.flowMoves?.includes(kind) ? this.momentum : 0;
  }

  private isRaisedLegKick(kind: AttackKind): boolean {
    return this.styleSpec.raisedLeg?.includes(kind) === true;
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
    const nextMaxHp = this.fullHp;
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
    input = this.applyStyleLimits(input);
    if (!hasAttackIntent(input)) {
      return;
    }
    this.bufferedInput = { ...input };
    this.bufferedInputMs = INPUT_BUFFER_MS;
  }

  /** Turns presses a boxer has no use for into slips, or into nothing. */
  private applyStyleLimits(input: InputState): InputState {
    if (!this.styleSpec.fistsOnly) {
      return input;
    }
    return {
      ...input,
      dodgeJustPressed:
        input.dodgeJustPressed || input.jumpJustPressed || input.downDiagonalJustPressed === true,
      jumpJustPressed: false,
      downDiagonalJustPressed: false,
      grabJustPressed: false,
    };
  }

  /** True while lying stunned on the ground, before starting to get up. */
  public get isFloored(): boolean {
    return (
      this.action === 'knockdown' &&
      this.hasFloorStun &&
      this.isGrounded &&
      this.stateTimerMs > GET_UP_MS
    );
  }

  public canUseSpecial(): boolean {
    return this.combatPoints >= SPECIAL_COST || this.storedSpecials > 0;
  }

  public applySpeedBoost(durationMs: number): void {
    this.speedBoostMs = Math.max(this.speedBoostMs, Math.max(0, durationMs));
  }

  public getSpeedBoostMs(): number {
    return this.speedBoostMs;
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
    if (this.action === 'stunned' || this.isFloored) {
      labels.push('STUN');
    }
    return labels;
  }

  public clearRoundTransientState(): void {
    this.hobbles.limpMs = 0;
    this.hobbles.armHurtMs = 0;
    this.hobbles.slowReactMs = 0;
    this.stunMeter = 0;
    this.speedBoostMs = 0;
    this.supportY = null;
  }

  public update(dtSec: number, timeMs: number, input: InputState, opponentX: number): void {
    const dt = Math.max(0, Math.min(dtSec, 0.06));
    const dtMs = dt * 1000;
    this.currentTimeMs = timeMs;
    this.opponentX = opponentX;
    input = this.applyStyleLimits(input);

    this.tickTimers(dtMs);
    this.timeBlockPress(input.blockHeld, dtMs);
    input = this.readBlockDodge(input);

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
      // Presses made while a hit paused the fight count too
      this.readGrapplePresses(this.bufferedInput);
      this.readGrapplePresses(input);
      this.clearBufferedInput();
      return;
    }

    if (
      this.action === 'ko' ||
      this.action === 'victory' ||
      this.action === 'stunned' ||
      this.action === 'hitstun' ||
      this.action === 'knockdown'
    ) {
      this.clearBufferedInput();
    } else {
      input = this.resolveBufferedJump(this.resolveBufferedInput(input), dtMs);
    }

    if (this.action === 'ko') {
      this.updateKoPhysics(dt);
      return;
    }

    if (this.action === 'victory') {
      this.updateVictoryPhysics(dt, opponentX);
      return;
    }

    if (this.action === 'stunned') {
      this.updateDizzyStunState(dt, dtMs);
      return;
    }

    if (this.action === 'hitstun' || this.action === 'knockdown') {
      this.updateStunState(dt, dtMs);
      return;
    }

    if (this.action === 'dodge') {
      this.updateDodgeState(dt, dtMs);
      return;
    }

    if (this.action === 'roll') {
      this.updateRollState(dt, dtMs);
      return;
    }

    if (this.action === 'backflip') {
      this.updateBackflipState(dt, dtMs, input);
      return;
    }

    if (this.action === 'special') {
      this.updateSpecialState(dt, dtMs);
      return;
    }

    if (this.action === 'attack') {
      this.updateAttackState(dt, dtMs, input);
      return;
    }

    if (this.blockStunMs > 0) {
      this.action = 'block';
      this.isBlocking = true;
      this.applyGroundFriction(dt, GROUND_FRICTION * 1.15);
      this.integratePhysics(dt);
      return;
    }

    // Auto-face opponent whenever grounded and in neutral/movement/crouch/block states
    if (this.isGrounded && Math.abs(opponentX - this.x) > 3) {
      this.facing = opponentX >= this.x ? 1 : -1;
    }

    this.pendingGrab ||= input.grabJustPressed === true;

    // 1. Auto combo
    if (this.isGrounded && input.specialJustPressed && this.canUseSpecial()) {
      this.startAutoCombo();
      this.integratePhysics(dt);
      return;
    }

    // 2. Left-Stick Down-Diagonal Acrobatics (Down-Back Roll & Down-Forward Low Slide)
    if (this.isGrounded && input.downDiagonalJustPressed) {
      const relMove = input.moveX * this.facing;
      if (relMove < -0.32 && !this.locked.has('roll')) {
        this.startRoll();
        this.integratePhysics(dt);
        return;
      }
      if (relMove > 0.32 && !this.locked.has('slide_attack')) {
        this.startAttack('slide_attack');
        this.integratePhysics(dt);
        return;
      }
    }

    // 3. Evasive dodge / weave
    if (this.isGrounded && input.dodgeJustPressed && this.stamina >= DODGE_STAMINA_COST) {
      this.startDodge(input);
      this.integratePhysics(dt);
      return;
    }

    // 4. Full Right-Stick 13-Sector & Keyboard Street-Fighting Attacks
    const wantsJump = this.isGrounded && input.jumpJustPressed;
    const triggeredAttack = this.selectTriggeredAttack(input);
    if (triggeredAttack !== null && wantsJump) {
      // Pressed together, they mean an air attack
      this.rememberAttackInput(input);
    } else if (triggeredAttack !== null) {
      this.startAttack(triggeredAttack.kind, triggeredAttack.pressed, triggeredAttack.slot);
      this.attackPress = { ...input, jumpJustPressed: false };
      this.integratePhysics(dt);
      return;
    }

    // 5. Directional Jump Launch (Jump Forward, Backflip, or Neutral Jump)
    if (wantsJump) {
      const relMove = input.moveX * this.facing;
      if (relMove < -0.32 && !this.locked.has('backflip')) {
        this.startBackflip();
        this.integratePhysics(dt);
        return;
      }

      this.startJump(input.moveX);
      this.integratePhysics(dt);
      return;
    }

    // 6. Block (standing or crouching)
    if (this.isGrounded && input.blockHeld) {
      this.isBlocking = true;
      if (!this.styleSpec.hasIronArms) {
        this.loseMomentum();
      }
      this.isCrouching = input.crouchHeld || input.aimY > 0.5;
      this.action = 'block';
      this.applyGroundFriction(dt, GROUND_FRICTION);
      this.regenerateStamina(dt, 11);
      this.integratePhysics(dt);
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

    const { combo, hitIndex } = this.currentAttack;
    const isLastHit = hitIndex >= (spec.laterHitsAtMs?.length ?? 0);
    const isFinisher = combo !== undefined && isLastHit && this.autoCombo?.isFinisher === true;
    const isPunch = spec.limb === 'arm';
    const { autoCombo, punchStun, limpMs, fistsOnly } = this.styleSpec;

    const box: AttackBox = {
      x: this.facing === 1 ? this.x + spec.startOffset : this.x - spec.reach,
      y: this.y - spec.boxTopOffset,
      width: spec.reach - spec.startOffset,
      height: spec.boxHeight,
      damage: this.computeOutgoingDamage(
        kind,
        isFinisher
          ? autoCombo.finisherDamage
          : spec.damage * (1 + this.momentumFor(kind) * MOMENTUM_DAMAGE),
      ),
      knockbackX: (isLastHit ? spec.knockbackX : EARLY_HIT_KNOCKBACK_X) * this.facing,
      knockbackY: isLastHit ? spec.knockbackY * (fistsOnly ? BOXING_LIFT : 1) : 0,
      hitstunMs: spec.hitstunMs,
      aimZone: spec.aimZone,
      kind,
      stunDamage: Math.round(spec.stunDamage * (isPunch ? punchStun : 1)),
      knocksDown: spec.knocksDown,
      stumble: spec.stumble,
      floorStunMs: spec.floorStunMs,
      pushesGuard: spec.pushesGuard,
      guardDamage: spec.guardDamage,
      hobble: spec.hobble,
      hobbleMs: spec.hobble === 'limp' ? limpMs : undefined,
    };
    if (isFinisher) {
      return {
        ...box,
        ...COMBO_FINISHER,
        knockbackX: COMBO_FINISHER.knockbackX * this.facing,
        knocksDown: true,
        combo: 'finisher',
      };
    }
    if (combo) {
      return {
        ...box,
        ...COMBO_HIT,
        knockbackX: COMBO_HIT.knockbackX * this.facing,
        knockbackY: 0,
        combo: 'hit',
      };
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
  }

  /** Tells the attacker how a strike went, for auto combos and pulls that depend on it. */
  public noteStrikeResult(wasClean: boolean): void {
    const combo = this.currentAttack?.combo;
    if (combo) {
      combo.landed ||= wasClean;
      combo.stopped ||= !wasClean;
    }
    const spec = this.currentAttack && ATTACK_SPECS[this.currentAttack.kind];
    if (wasClean && spec?.stumble === 'pulled') {
      this.vx = -this.facing * PULL_STEP_BACK_SPEED;
    }
    if (spec?.slideBackSpeed !== undefined && !combo) {
      this.vx = -this.facing * spec.slideBackSpeed;
    }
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

    // Once an auto combo is rolling, someone else's hit can't cut it short
    const hasSuperArmor = this.action === 'special' && this.autoCombo?.isRolling === true;

    if (!hasSuperArmor && !attack.pinned && Math.abs(attackerX - this.x) > 2) {
      this.facing = attackerX > this.x ? 1 : -1;
    }

    // 1. Manual guard check. It stops every strike, whatever its height
    const canGuard = this.isGuarding;
    if (canGuard) {
      const chipDamage = Math.max(1, Math.round(attack.damage * resistMult * this.guardDamageTaken(attack.guardDamage)));
      this.hp = Math.max(0, this.hp - chipDamage);
      this.guard = Math.max(0, this.guard - GUARD.hitCost - attack.damage);
      this.guardRecoverDelayMs = GUARD.recoverDelayMs;
      const guardBroken = this.guard <= 0 && this.hp > 0;
      this.vx = awayDir * Math.max(120, Math.abs(attack.knockbackX) * (attack.pushesGuard ? 1 : this.isRooted ? 0.45 * ROOTED_KNOCKBACK : 0.45));
      this.blockFlashMs = 150;
      this.blockStunMs = 130;

      if (this.hp <= 0) {
        this.hp = 0;
        this.enterKo(awayDir, Math.abs(attack.knockbackX));
      } else if (guardBroken) {
        this.breakGuard();
      } else {
        this.action = 'block';
        this.isBlocking = true;
      }

      return {
        landed: false,
        blocked: true,
        autoBlocked: false,
        guardBroken,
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
      this.random() < autoBlockChance
    ) {
      const mitigatedDamage = Math.max(1, Math.round(attack.damage * resistMult * BLOCK_DAMAGE_TAKEN.auto));
      this.hp = Math.max(0, this.hp - mitigatedDamage);
      this.isCrouching = attack.aimZone === 'low';
      this.vx = awayDir * Math.max(95, Math.abs(attack.knockbackX) * 0.35);
      this.blockFlashMs = 175;
      this.blockStunMs = 140;

      if (this.hp <= 0) {
        this.hp = 0;
        this.enterKo(awayDir, Math.abs(attack.knockbackX));
      } else {
        this.action = 'block';
        this.isBlocking = true;
      }

      return {
        landed: false,
        blocked: true,
        autoBlocked: true,
        stunned: false,
        hobbleApplied: null,
        damageDealt: mitigatedDamage,
      };
    }

    // 3. Super-armor absorb during an auto combo (ignores hitstun, 50% reduced damage)
    if (hasSuperArmor) {
      const armoredDamage = Math.max(1, Math.round(attack.damage * resistMult * 0.5));
      this.hp = Math.max(0, this.hp - armoredDamage);
      this.hitFlashMs = 130;

      let hobbleApplied: HobbleKind | null = null;
      if (this.hp > 0 && attack.hobble !== undefined) {
        hobbleApplied = this.applyHobble(attack.hobble, attack.hobbleMs);
      }

      if (this.hp <= 0) {
        this.hp = 0;
        this.enterKo(awayDir, Math.abs(attack.knockbackX));
      } else {
        this.stunMeter = Math.min(95, this.stunMeter + (attack.stunDamage ?? 20) * 0.5);
      }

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
    const wasOffBalance = this.stumble !== null;
    const damageDealt = Math.max(
      1,
      Math.round(attack.damage * resistMult * (wasOffBalance ? OFF_BALANCE_DAMAGE : 1)),
    );
    const stunDamage = attack.stunDamage ?? 20;
    // A good shove uproots anyone
    const isRooted = this.isRooted && !attack.pushesGuard;
    const standsFirm =
      isRooted &&
      this.action === 'attack' &&
      attack.damage < ROOTED_BREAK_DAMAGE &&
      !attack.knocksDown &&
      !attack.stumble &&
      !attack.combo &&
      damageDealt < this.hp &&
      this.stunMeter + stunDamage < 100;
    if (standsFirm) {
      this.hp -= damageDealt;
      this.stunMeter += stunDamage;
      this.hitFlashMs = 130;
      return {
        landed: true,
        blocked: false,
        autoBlocked: false,
        stunned: false,
        hobbleApplied: attack.hobble === undefined ? null : this.applyHobble(attack.hobble, attack.hobbleMs),
        damageDealt,
        stoodFirm: true,
      };
    }
    const knockback = Math.abs(attack.knockbackX) * (isRooted ? ROOTED_KNOCKBACK : 1);
    this.stumbleKind = null;
    this.followUpFrom = null;
    this.loseMomentum();
    this.hp = Math.max(0, this.hp - damageDealt);
    this.comboCount = 0;
    this.comboResetTimerMs = 0;
    this.currentAttack = null;
    this.isBlocking = false;
    this.blockStunMs = 0;
    this.hitFlashMs = 155;

    let hobbleApplied: HobbleKind | null = null;
    if (attack.hobble !== undefined) {
      hobbleApplied = this.applyHobble(attack.hobble, attack.hobbleMs);
    }

    if (this.hp <= 0) {
      this.hp = 0;
      this.enterKo(awayDir, Math.abs(attack.knockbackX));
      return {
        landed: true,
        blocked: false,
        autoBlocked: false,
        stunned: false,
        hobbleApplied,
        damageDealt,
        wasOffBalance,
      };
    }

    if (attack.pinned) {
      return {
        landed: true,
        blocked: false,
        autoBlocked: false,
        stunned: false,
        hobbleApplied,
        damageDealt,
        wasOffBalance,
      };
    }

    // Accumulate Stun Meter & check for dizzy stun threshold
    this.stunMeter = Math.min(100, this.stunMeter + stunDamage);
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
      return {
        landed: true,
        blocked: false,
        autoBlocked: false,
        stunned,
        hobbleApplied,
        damageDealt,
        wasOffBalance,
      };
    }

    this.vx = awayDir * knockback;
    if (attack.knockbackY < 0) {
      this.vy = attack.knockbackY;
      this.isGrounded = false;
    }

    if (attack.knocksDown) {
      this.action = 'knockdown';
      this.isCrouching = false;
      this.hasFloorStun = attack.floorStunMs !== undefined;
      this.stateTimerMs = Math.max(480, attack.floorStunMs ?? attack.hitstunMs);
      this.vy = Math.min(this.vy, attack.knockbackY < 0 ? attack.knockbackY : -220);
      this.isGrounded = false;
    } else {
      this.action = 'hitstun';
      this.isCrouching = false;
      this.stateTimerMs = Math.max(160, attack.hitstunMs);
      if (attack.stumble && this.isGrounded) {
        this.stumbleKind = attack.stumble;
        if (attack.stumble === 'pulled') {
          this.vx = -this.vx;
        } else {
          this.facing = this.facing === 1 ? -1 : 1;
        }
      }
    }

    return {
      landed: true,
      blocked: false,
      autoBlocked: false,
      stunned: false,
      hobbleApplied,
      damageDealt,
      wasOffBalance,
    };
  }

  /** Returns whether a grab was pressed since the last call. */
  public takeGrabPress(): boolean {
    const pressed = this.pendingGrab;
    this.pendingGrab = false;
    return pressed;
  }

  private readGrapplePresses(input: InputState | null): void {
    if (input === null) {
      return;
    }
    this.pendingGrab ||= input.grabJustPressed === true;
    this.pendingHoldPress = aimSpotOf(input) ?? this.pendingHoldPress;
    if (hasAttackIntent(input) || input.jumpJustPressed || input.dodgeJustPressed) {
      this.pendingStruggles += 1;
    }
  }

  /** Returns the latest choice made while holding an opponent, once. */
  public takeHoldPress(): AimSpot | null {
    const pressed = this.pendingHoldPress;
    this.pendingHoldPress = null;
    return pressed;
  }

  /** Returns how many presses a held fighter has made to break free since the last call. */
  public takeStruggles(): number {
    const struggles = this.pendingStruggles;
    this.pendingStruggles = 0;
    return struggles;
  }

  /**
   * True when the block now up was pressed in time to take down whoever is throwing a strike.
   *
   * @param strikeMs How long ago the strike began.
   */
  public isPerfectBlock(strikeMs: number): boolean {
    const windowMs = clamp(strikeMs, PERFECT_BLOCK.windowMs, PERFECT_BLOCK.maxWindowMs);
    return (
      this.canPerfectBlock &&
      !this.locked.has('perfect_block') &&
      this.action === 'block' &&
      this.isGrounded &&
      this.canPressBePerfect &&
      this.sinceBlockPressMs <= windowMs
    );
  }

  /** Comes out of a broken hold, sliding back and open for a moment. */
  public breakAway(dir: 1 | -1, speed: number, openMs: number): void {
    this.vx = dir * speed;
    if (openMs > 0) {
      this.action = 'hitstun';
      this.stateTimerMs = openMs;
      this.stumbleKind = null;
    }
  }

  /** Pulled off balance by a boxer's perfect block: still standing, but open to a counter. */
  public loseBalance(openMs: number): void {
    this.loseMomentum();
    this.currentAttack = null;
    this.isBlocking = false;
    this.isCrouching = false;
    this.vx = this.facing * PARRY_PULL_SPEED;
    this.action = 'hitstun';
    this.stateTimerMs = openMs;
    this.stumbleKind = 'pulled';
  }

  public preventGrabs(durationMs: number): void {
    this.grabImmuneMs = durationMs;
  }

  public canStartGrapple(): boolean {
    return (
      !this.styleSpec.fistsOnly &&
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
    if (this.action === 'special') {
      return this.currentAttack?.combo?.stopped === true;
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
      this.action === 'stunned'
    );
  }

  /** True when this fighter is blocking and might catch a kick by luck. Players time it instead. */
  public canCatchKick(kind: AttackKind): boolean {
    return (
      !this.canPerfectBlock &&
      ATTACK_SPECS[kind].catchable === true &&
      this.isGrounded &&
      this.action === 'block'
    );
  }

  public enterGrapple(role: 'grapple' | 'grabbed', facing: 1 | -1): void {
    this.action = role;
    this.loseMomentum();
    this.facing = facing;
    this.vx = 0;
    this.vy = 0;
    this.currentAttack = null;
    this.isBlocking = false;
    this.isCrouching = false;
    this.blockStunMs = 0;
    this.pendingGrab = false;
    this.pendingHoldPress = null;
    this.pendingStruggles = 0;
    this.heldBy = null;
    this.bufferedJump = null;
    this.clearBufferedInput();
    this.setGrapplePose(null, 0, 0);
  }

  public setGrapplePose(
    move: GrappleMove | null,
    windup: number,
    recovery: number,
    elapsedMs = 0,
  ): void {
    this.grapplePose = { move, windup, recovery, elapsedMs };
  }

  public leaveGrapple(): void {
    if (this.action === 'grapple' || this.action === 'grabbed') {
      this.action = 'idle';
    }
  }

  /** Counts a landed grapple move toward the combo and returns its damage. */
  public landGrappleMove(move: GrappleMove): number {
    const spec = GRAPPLE_MOVES[move];
    this.comboCount += 1;
    this.comboResetTimerMs = COMBO_RESET_MS;
    const isLimbHurt =
      (spec.limb === 'arm' && this.hobbles.armHurtMs > 0) ||
      (spec.limb === 'leg' && this.hobbles.limpMs > 0);
    const strengthMult = 1 + this.stats.strength * STAT_EFFECTS.strength.damageMultPerPt;
    return Math.max(1, Math.round(spec.damage * strengthMult * (isLimbHurt ? HURT_LIMB_DAMAGE : 1)));
  }

  public reset(x: number, facing: 1 | -1): void {
    this.clearRoundTransientState();

    this.x = x;
    this.y = this.stageConfig.groundY;
    this.prevX = this.x;
    this.prevY = this.y;
    this.vx = 0;
    this.vy = 0;
    this.facing = facing;

    this.maxHp = this.fullHp;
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
    this.afterimages?.clear();

    this.currentAttack = null;
    this.followUpFrom = null;
    this.followUpMs = 0;
    this.raisedKicks = 0;
    this.loseMomentum();
    this.raisedPress = null;
    this.stumbleKind = null;
    this.crouchRiseTimerMs = 0;
    this.hitFlashMs = 0;
    this.blockFlashMs = 0;
    this.guard = GUARD.max;
    this.guardRecoverDelayMs = 0;
    this.guardAgainst = null;
    this.blockStunMs = 0;
    this.wasBlockHeld = false;
    this.sinceBlockPressMs = Infinity;
    this.canPressBePerfect = false;
    this.grabImmuneMs = 0;
    this.pendingGrab = false;
    this.bufferedJump = null;
    this.airAttackWaitMs = 0;
    this.hasFloorStun = false;
    this.clearBufferedInput();
    this.staminaRegenDelayMs = 0;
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
  }

  public getEffectiveFloorY(): number {
    return this.supportY !== null
      ? Math.min(this.stageConfig.groundY, this.supportY)
      : this.stageConfig.groundY;
  }

  private getEffectiveWalkSpeed(): number {
    const speedStatMult = 1 + this.stats.speed * STAT_EFFECTS.speed.moveMultPerPt;
    const boostMult = this.speedBoostMs > 0 ? 1.35 : 1;
    const limpMult = this.hobbles.limpMs > 0 ? 0.72 : 1;
    return WALK_SPEED * this.styleSpec.walkSpeed * speedStatMult * boostMult * limpMult;
  }

  private getEffectiveDodgeSpeed(): number {
    const speedStatMult = 1 + this.stats.speed * STAT_EFFECTS.speed.moveMultPerPt;
    return DODGE_SPEED * speedStatMult * (this.styleSpec.slips ? SLIP_SPEED : 1);
  }

  private getEffectiveJumpVy(): number {
    const limpMult = this.hobbles.limpMs > 0 ? 0.86 : 1;
    return JUMP_VY * limpMult;
  }

  /** Speed also brings strikes out sooner. It doesn't change how long they can hit for. */
  private getWindupRate({ kind, elapsedMs }: ActiveAttackState): number {
    return elapsedMs < ATTACK_SPECS[kind].startupMs
      ? 1 + this.stats.speed * STAT_EFFECTS.speed.windupRatePerPt
      : 1;
  }

  public getEffectiveRecoveryMs(spec: AttackSpec): number {
    const speedFactor = Math.max(
      0.35,
      1 - this.stats.speed * STAT_EFFECTS.speed.recoveryReductionPerPt,
    );
    const slowFactor = this.hobbles.slowReactMs > 0 ? 1.28 : 1;
    return spec.recoveryMs * speedFactor * slowFactor;
  }

  private computeOutgoingDamage(kind: AttackKind, baseDamage: number): number {
    const isPunch = ATTACK_SPECS[kind].limb === 'arm';
    const { punchDamage, kickDamage } = this.styleSpec;
    const styleMult = isPunch ? punchDamage : kickDamage;
    const strengthMult = 1 + this.stats.strength * STAT_EFFECTS.strength.damageMultPerPt;
    const isLimbHurt = isPunch ? this.hobbles.armHurtMs > 0 : this.hobbles.limpMs > 0;
    const limbMult = isLimbHurt ? HURT_LIMB_DAMAGE : 1;
    return Math.max(1, Math.round(baseDamage * styleMult * strengthMult * limbMult));
  }

  private applyHobble(kind: HobbleKind, limpMs = LIMP_DURATION_MS): HobbleKind {
    switch (kind) {
      case 'limp':
        this.hobbles.limpMs = Math.max(this.hobbles.limpMs, limpMs);
        return 'limp';
      case 'arm_hurt':
        this.hobbles.armHurtMs = ARM_HURT_DURATION_MS;
        return 'arm_hurt';
      case 'slow_react':
        this.hobbles.slowReactMs = SLOW_REACT_DURATION_MS;
        return 'slow_react';
    }
  }

  private tickTimers(dtMs: number): void {
    this.airAttackWaitMs = Math.max(0, this.airAttackWaitMs - dtMs);
    this.grabImmuneMs = Math.max(0, this.grabImmuneMs - dtMs);
    this.recoverGuard(dtMs);
    this.strikeMs = this.timedStrike === this.currentAttack ? this.strikeMs + dtMs : dtMs;
    this.timedStrike = this.currentAttack;
    if (this.guardAgainst !== null) {
      this.guardAgainst.ageMs += dtMs;
      this.guardAgainst.leftMs -= dtMs;
      if (this.guardAgainst.leftMs <= 0) {
        this.guardAgainst = null;
      }
    }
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
    if (this.followUpMs > 0) {
      this.followUpMs = Math.max(0, this.followUpMs - dtMs);
      if (this.followUpMs <= 0) {
        this.followUpFrom = null;
      }
    }
    if (this.momentumMs > 0 && this.action !== 'attack') {
      this.momentumMs -= dtMs;
      if (this.momentumMs <= 0) {
        this.loseMomentum();
      }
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

    this.afterimages?.age(dtMs);
  }

  private regenerateStamina(dt: number, ratePerSec: number): void {
    if (this.staminaRegenDelayMs > 0 || this.stamina >= this.maxStamina) {
      return;
    }
    const enduranceMult =
      1 + this.stats.endurance * STAT_EFFECTS.endurance.staminaRegenMultPerPt;
    this.stamina = Math.min(this.maxStamina, this.stamina + ratePerSec * enduranceMult * dt);
  }

  /**
   * Pulling back while blocking dodges. Backing away first and then blocking is only a block. A pull
   * made while a blocked hit still has the fighter pinned is remembered until it lets go.
   */
  private readBlockDodge(input: InputState): InputState {
    const back = -input.moveX * this.facing;
    const isBackHeld = back > (this.wasBackHeld ? BLOCK_DODGE_PULL.rearm : BLOCK_DODGE_PULL.trigger);
    this.wantsBlockDodge =
      input.blockHeld &&
      isBackHeld &&
      (this.wantsBlockDodge || (!this.wasBackHeld && this.isGuarding));
    this.wasBackHeld = isBackHeld;
    if (!this.wantsBlockDodge || this.action !== 'block' || this.blockStunMs > 0) {
      return input;
    }
    this.wantsBlockDodge = false;
    return { ...input, dodgeJustPressed: true };
  }

  /** Only a fresh press can be perfect, so a block held from before the attack never is. */
  private timeBlockPress(isHeld: boolean, dtMs: number): void {
    this.sinceBlockPressMs += dtMs;
    if (isHeld && !this.wasBlockHeld) {
      this.canPressBePerfect = this.sinceBlockPressMs >= PERFECT_BLOCK.retryMs;
      this.sinceBlockPressMs = 0;
    }
    this.wasBlockHeld = isHeld;
  }

  private get isGuarding(): boolean {
    return this.action === 'block' || this.isBlocking;
  }

  /** Shapes the block to meet an attack that is on its way. */
  public readyGuard(kind: AttackKind): void {
    this.guardAgainst = { kind, ageMs: this.guardAgainst?.ageMs ?? 0, leftMs: GUARD_POSE_HOLD_MS };
  }

  /** Share of a blocked hit's damage that gets through, which grows as the guard wears down. */
  private guardDamageTaken(attackShare: number = BLOCK_DAMAGE_TAKEN.manual): number {
    const weakness = clamp(1 - this.guard / GUARD.weakBelow, 0, 1);
    return Math.max(attackShare, lerp(BLOCK_DAMAGE_TAKEN.manual, GUARD.weakDamageTaken, weakness));
  }

  private breakGuard(): void {
    this.guard = GUARD.afterBreak;
    this.guardAgainst = null;
    this.blockFlashMs = 0;
    this.blockStunMs = 0;
    this.isBlocking = false;
    this.isCrouching = false;
    this.stumbleKind = null;
    this.action = 'hitstun';
    this.stateTimerMs = GUARD.breakOpenMs;
  }

  private recoverGuard(dtMs: number): void {
    if (this.guardRecoverDelayMs > 0) {
      this.guardRecoverDelayMs -= dtMs;
      return;
    }
    const rate = this.action === 'block' ? GUARD.recoverPerSecBlocking : GUARD.recoverPerSec;
    const enduranceMult = 1 + this.stats.endurance * STAT_EFFECTS.endurance.staminaRegenMultPerPt;
    this.guard = Math.min(GUARD.max, this.guard + (rate * enduranceMult * dtMs) / 1000);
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

  /** Remembers a jump pressed while busy or just before landing, so it isn't lost. */
  private resolveBufferedJump(input: InputState, dtMs: number): InputState {
    if (input.jumpJustPressed) {
      this.bufferedJump = { moveX: input.moveX, msLeft: JUMP_BUFFER_MS };
    } else if (this.bufferedJump !== null) {
      this.bufferedJump.msLeft -= dtMs;
      if (this.bufferedJump.msLeft <= 0) {
        this.bufferedJump = null;
      }
    }
    if (this.bufferedJump === null || !this.isGrounded || this.isCommittedToMove()) {
      return input;
    }
    const { moveX } = this.bufferedJump;
    this.bufferedJump = null;
    return { ...input, moveX, jumpJustPressed: true };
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

    const canStart =
      this.isGrounded ||
      (!this.styleSpec.fistsOnly && !this.airAttackUsed && this.airAttackWaitMs <= 0 && !buffered.specialJustPressed);
    if (!canStart) {
      return input;
    }

    this.clearBufferedInput();
    if (hasAttackIntent(input)) {
      return { ...input, grabJustPressed: buffered.grabJustPressed };
    }
    return {
      ...input,
      aimY: buffered.aimY,
      crouchHeld: buffered.crouchHeld,
      punchJustPressed: buffered.punchJustPressed,
      kickJustPressed: buffered.kickJustPressed,
      specialJustPressed: buffered.specialJustPressed,
      rightStickAttack: buffered.rightStickAttack,
      grabJustPressed: buffered.grabJustPressed,
    };
  }

  /**
   * The strike a press leads to in this fighter's style, or null if it can't start one.
   * `pressed` is what the same press gives on its own.
   */
  private selectTriggeredAttack(
    input: InputState,
    crouching = this.isCrouching || input.crouchHeld,
  ): { kind: AttackKind; pressed: AttackKind; slot: StrikeSlot } | null {
    const slot = this.selectStrikeSlot(input, crouching);
    if (slot === null) {
      return null;
    }
    const { raisedLeg, comboKicks } = this.styleSpec;
    const pressed = this.strikeFor(slot);
    const isStraightAfter = this.currentAttack !== null || this.followUpFrom !== null;
    const side = sideAndHeight(slot);
    if (comboKicks && !this.locked.has('combo_kicks') && isStraightAfter && side?.isKick && side.height === this.lastHitHeight) {
      return { kind: comboKicks[side.height], pressed, slot };
    }
    const { raisedKick } = this;
    if (raisedLeg && raisedKick !== null && pressed === this.raisedPress) {
      const next = (raisedLeg.indexOf(raisedKick) + 1) % raisedLeg.length;
      return { kind: raisedLeg[next], pressed, slot };
    }
    return { kind: (this.followUpFrom === pressed && this.followUpOf(pressed)) || pressed, pressed, slot };
  }

  /** What comes out when the same press is made again straight after `kind`. */
  private followUpOf(kind: AttackKind): AttackKind | undefined {
    const next = this.styleSpec.followUps[kind];
    return next && !this.locked.has(next) ? next : undefined;
  }

  private selectStrikeSlot(input: InputState, crouching: boolean): StrikeSlot | null {
    const sector: RightStickSector | null = input.rightStickAttack ?? null;

    if (!this.isGrounded) {
      if (this.styleSpec.fistsOnly) {
        return null;
      }
      const spot = this.airAttackUsed || this.airAttackWaitMs > 0 ? null : aimSpotOf(input);
      return spot && `air_${spot}`;
    }

    if (sector === 'low_kick') {
      return this.styleSpec.strikes.leg_kick === BASIC_STRIKES.leg_kick ? 'low_sweep' : 'leg_kick';
    }
    if (sector !== null) {
      if (crouching && sector === 'straight_punch') {
        return 'low_punch';
      }
      if (
        crouching &&
        (sector === 'straight_kick' || sector === 'lower_kick' || sector === 'leg_kick')
      ) {
        return 'low_sweep';
      }
      return sector;
    }

    if (input.punchJustPressed) {
      if (input.aimY < -0.4 || (this.crouchRiseTimerMs > 0 && !input.crouchHeld)) {
        return 'uppercut';
      }
      return crouching || input.aimY > 0.4 ? 'low_punch' : 'straight_punch';
    }

    if (input.kickJustPressed) {
      if (crouching || input.aimY > 0.4) {
        return 'low_sweep';
      }
      return input.aimY < -0.4 ? 'high_kick' : 'straight_kick';
    }

    return null;
  }

  private startAttack(chosenKind: AttackKind, pressed = chosenKind, slot: StrikeSlot | null = null): void {
    const distance = Math.abs(this.opponentX - this.x);
    const surprises = this.styleSpec.surprises.filter(({ strike }) => !this.locked.has(strike));
    const kind = varyAttack(chosenKind, surprises, distance, this.random);
    const spec = ATTACK_SPECS[kind];
    const fromRaisedLeg = this.raisedKick !== null;
    const side = slot && sideAndHeight(slot);
    this.lastHitHeight = side && !side.isKick ? side.height : null;
    this.raisedKicks = this.isRaisedLegKick(kind) ? (fromRaisedLeg ? this.raisedKicks : 0) + 1 : 0;
    this.raisedPress = pressed;
    this.buildMomentum(kind);
    this.action = 'attack';
    this.isBlocking = false;
    this.isCrouching = spec.lowProfile;
    this.attackPress = null;
    this.currentAttack = {
      kind,
      elapsedMs: fromRaisedLeg
        ? RAISED_LEG_HEAD_START_MS
        : this.momentumFor(kind) * MOMENTUM_HEAD_START_MS,
      connected: false,
      hitIndex: 0,
      fromRaisedLeg,
    };
    this.followUpFrom = null;

    if (chosenKind === this.styleSpec.strikes.uppercut) {
      this.crouchRiseTimerMs = 0;
    }

    if (this.stamina > 0) {
      this.stamina = Math.max(0, this.stamina - spec.staminaCost);
      this.staminaRegenDelayMs = Math.max(this.staminaRegenDelayMs, 260);
    }

    if (spec.air) {
      this.airAttackUsed = true;
      // Turns to an opponent this fighter has jumped over
      if (distance > 8 && distance <= AIR_STEER_RANGE_PX) {
        this.facing = this.opponentX > this.x ? 1 : -1;
      }
      this.vy = spec.air.rise;
    } else {
      this.vx = this.facing * spec.lungeVx;
      if (spec.evadeMs !== undefined) {
        this.dodgeInvulnMs = spec.evadeMs;
        this.ghostSampleTimerMs = 60;
      }
      if (kind === 'slide_attack') {
        this.afterimages?.add(-this.facing * 20, 0, 35);
        this.ghostSampleTimerMs = 60;
      }
    }
  }

  /** Carries an air attack to the opponent, and keeps it ready to hit until the fighter lands. */
  private steerAirAttack(attack: ActiveAttackState, spec: AttackSpec, dtMs: number): void {
    const { air } = spec;
    if (!air || this.isGrounded) {
      return;
    }
    const justReady = attack.elapsedMs >= spec.startupMs && attack.elapsedMs - dtMs < spec.startupMs;
    if (justReady && air.dive !== undefined) {
      this.vy = air.dive;
    }
    attack.elapsedMs = Math.min(attack.elapsedMs, spec.startupMs + spec.activeMs * 0.6);
    if (attack.connected) {
      return;
    }
    const ahead = (this.opponentX - this.x) * this.facing;
    this.vx =
      ahead > 0 && ahead <= AIR_STEER_RANGE_PX
        ? this.facing * clamp((ahead - spec.reach * 0.6) * 12, 0, air.speed)
        : this.facing * Math.max(this.vx * this.facing, air.speed * 0.6);
  }

  private startAutoCombo(): void {
    if (this.combatPoints >= SPECIAL_COST) {
      this.combatPoints = clamp(this.combatPoints - SPECIAL_COST, 0, MAX_COMBAT_POINTS);
    } else if (this.storedSpecials > 0) {
      this.storedSpecials -= 1;
    }
    this.action = 'special';
    this.isBlocking = false;
    this.isCrouching = false;
    this.followUpFrom = null;
    this.afterimages?.add(-this.facing * 22, 0, 30);
    this.ghostSampleTimerMs = 55;
    this.startComboMove(0, COMBO_LEAD_IN_MS);
  }

  /** Starts one of the combo's moves, after stepping in for `leadInMs`. */
  private startComboMove(move: number, leadInMs = 0): void {
    const kind = this.styleSpec.autoCombo.moves[move];
    if (ATTACK_SPECS[kind].air) {
      this.vy = COMBO_HOP_VY;
      this.isGrounded = false;
    }
    this.currentAttack = {
      kind,
      elapsedMs: -leadInMs,
      connected: false,
      hitIndex: 0,
      combo: { move, landed: false, stopped: false },
    };
  }

  /**
   * Plays an auto combo. Each move that lands leads straight into the next. If one is blocked or
   * misses, the combo ends there and leaves the fighter open.
   */
  private updateSpecialState(dt: number, dtMs: number): void {
    const attack = this.currentAttack;
    const combo = attack?.combo;
    if (!attack || !combo) {
      this.action = this.isGrounded ? 'idle' : 'fall';
      this.integratePhysics(dt);
      return;
    }

    attack.elapsedMs += dtMs;
    this.countLaterHits(attack);
    const spec = ATTACK_SPECS[attack.kind];
    const activeEndMs = spec.startupMs + spec.activeMs;
    if (attack.elapsedMs >= activeEndMs) {
      combo.stopped ||= !combo.landed;
      if (!combo.stopped && combo.move + 1 < this.styleSpec.autoCombo.moves.length) {
        this.startComboMove(combo.move + 1);
      }
    }

    if (attack.elapsedMs < activeEndMs && !combo.stopped) {
      this.chaseOpponent(spec, combo.move === 0 ? COMBO_STEP_IN_SPEED : COMBO_CHASE_SPEED);
      this.ghostSampleTimerMs -= dtMs;
      if (this.ghostSampleTimerMs <= 0) {
        this.ghostSampleTimerMs = 62;
        this.afterimages?.add(0, 0, 0, 3);
      }
    } else if (this.isGrounded) {
      this.applyGroundFriction(dt, GROUND_FRICTION * 1.25);
    }
    this.integratePhysics(dt);

    const openMs = combo.stopped ? COMBO_FAIL_MS : 0;
    if (
      this.currentAttack === attack &&
      attack.elapsedMs >= activeEndMs + this.getEffectiveRecoveryMs(spec) + openMs
    ) {
      this.currentAttack = null;
      this.action = this.isGrounded ? 'idle' : this.vy < 0 ? 'jump' : 'fall';
    }
  }

  /** Moves in until the strike is well within reach, but never faster than `maxSpeed`. */
  private chaseOpponent(spec: AttackSpec, maxSpeed: number): void {
    const ahead = (this.opponentX - this.x) * this.facing;
    const gap = ahead - spec.reach * 0.72;
    // Closing the gap over a few steps keeps this from overshooting
    this.vx = this.facing * clamp(gap * 20, 0, maxSpeed);
  }

  /** Lets a move that lands several hits strike again each time the next one comes around. */
  private countLaterHits(attack: ActiveAttackState): void {
    const nextHitMs = ATTACK_SPECS[attack.kind].laterHitsAtMs?.[attack.hitIndex];
    if (nextHitMs !== undefined && attack.elapsedMs >= nextHitMs) {
      attack.hitIndex += 1;
      attack.connected = false;
    }
  }

  private startJump(moveX: number): void {
    const relMove = moveX * this.facing;
    this.vy = this.getEffectiveJumpVy();
    this.isGrounded = false;
    this.airAttackUsed = false;
    this.airAttackWaitMs = AIR_ATTACK_WAIT_MS;
    this.isCrouching = false;
    this.isBlocking = false;
    if (relMove > 0.32) {
      this.vx = this.facing * JUMP_FORWARD_VX;
    } else if (Math.abs(moveX) > 0.12) {
      this.vx = clamp(moveX, -1, 1) * this.getEffectiveWalkSpeed() * 0.96;
    }
    this.action = 'jump';
  }

  private startBackflip(): void {
    this.afterimages?.clear();
    this.afterimages?.add(this.facing * 16, 4, 40);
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
        this.startAttack(midairAttack.kind, midairAttack.pressed);
        this.integratePhysics(dt);
        return;
      }
    }

    if (this.ghostSampleTimerMs <= 0 && this.stateTimerMs > 70) {
      this.ghostSampleTimerMs = 75;
      this.afterimages?.add(0, 0, 0, 2);
    }

    this.regenerateStamina(dt, 18);
    this.integratePhysics(dt);

    if (!this.isGrounded && this.stateTimerMs <= 0) {
      this.stateTimerMs = 0;
      this.action = this.vy < 0 ? 'jump' : 'fall';
    }
  }

  private startRoll(): void {
    this.afterimages?.clear();
    this.afterimages?.add(this.facing * 20, 0, 40);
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
    this.ghostSampleTimerMs = 65;
  }

  private updateRollState(dt: number, dtMs: number): void {
    this.stateTimerMs -= dtMs;
    this.ghostSampleTimerMs -= dtMs;

    if (this.ghostSampleTimerMs <= 0 && this.stateTimerMs > 45) {
      this.ghostSampleTimerMs = 65;
      this.afterimages?.add(0, 0, 0, 2);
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

    // Two trails appear at once, so even a short dodge reads as fast
    this.afterimages?.clear();
    this.afterimages?.add(-dir * 38, 0, 75);
    this.afterimages?.add(-dir * 18, 0, 25);
    this.ghostSampleTimerMs = 55;
  }

  private updateDodgeState(dt: number, dtMs: number): void {
    this.stateTimerMs -= dtMs;
    this.ghostSampleTimerMs -= dtMs;

    if (this.ghostSampleTimerMs <= 0 && this.stateTimerMs > 40) {
      this.ghostSampleTimerMs = 60;
      this.afterimages?.add(0, 0, 0, 2);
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

  /** True when jump was pressed at nearly the same time as a standing strike, meaning an air attack. */
  private canCancelIntoJump(attack: ActiveAttackState, input: InputState): boolean {
    return (
      input.jumpJustPressed &&
      this.isGrounded &&
      this.attackPress !== null &&
      !attack.connected &&
      attack.elapsedMs <= Math.min(JUMP_CANCEL_MS, ATTACK_SPECS[attack.kind].startupMs)
    );
  }

  private updateAttackState(dt: number, dtMs: number, input: InputState): void {
    if (this.currentAttack === null) {
      this.action = this.isGrounded ? 'idle' : 'fall';
      this.integratePhysics(dt);
      return;
    }

    this.currentAttack.elapsedMs += dtMs * this.getWindupRate(this.currentAttack);
    this.countLaterHits(this.currentAttack);
    const currentKind = this.currentAttack.kind;
    const spec = ATTACK_SPECS[currentKind];
    if (this.canCancelIntoJump(this.currentAttack, input)) {
      const press = this.attackPress;
      this.currentAttack = null;
      this.startJump(input.moveX);
      if (press) {
        this.rememberAttackInput(press);
      }
      this.integratePhysics(dt);
      return;
    }
    this.steerAirAttack(this.currentAttack, spec, dtMs);
    const recoveryMs = this.getEffectiveRecoveryMs(spec);
    const totalMs = spec.startupMs + spec.activeMs + recoveryMs;
    const cancelWindowStartMs = spec.startupMs + spec.activeMs + 20;

    // Allow dodge or down-diagonal roll/slide canceling during recovery
    if (this.isGrounded && this.currentAttack.elapsedMs >= cancelWindowStartMs) {
      if (input.downDiagonalJustPressed) {
        const relMove = input.moveX * this.facing;
        if (relMove < -0.32 && !this.locked.has('roll')) {
          this.startRoll();
          this.integratePhysics(dt);
          return;
        }
        if (relMove > 0.32 && currentKind !== 'slide_attack' && !this.locked.has('slide_attack')) {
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
      if (this.bufferedInput !== null && spec.chainsEarly) {
        const next = this.selectTriggeredAttack(this.bufferedInput, this.bufferedInput.crouchHeld);
        const nextKind =
          next?.kind === currentKind
            ? (this.followUpOf(currentKind) ?? currentKind)
            : next?.kind;
        // After the last kick in a row the foot has to come down first
        const mustLand =
          nextKind !== undefined &&
          this.isRaisedLegKick(currentKind) &&
          this.isRaisedLegKick(nextKind) &&
          this.raisedKick === null;
        if (next && nextKind !== undefined && nextKind !== currentKind && !mustLand) {
          this.clearBufferedInput();
          this.startAttack(nextKind, next.pressed, next.slot);
          this.integratePhysics(dt);
          return;
        }
      }
    }

    if (currentKind === 'slide_attack' && this.currentAttack.elapsedMs < spec.startupMs + spec.activeMs) {
      this.ghostSampleTimerMs -= dtMs;
      if (this.ghostSampleTimerMs <= 0) {
        this.ghostSampleTimerMs = 70;
        this.afterimages?.add(0, 0, 0, 2);
      }
    }

    if (this.isPassingBy && this.isGrounded) {
      this.vx = this.facing * (spec.passSpeed ?? 0);
      this.ghostSampleTimerMs -= dtMs;
      if (this.ghostSampleTimerMs <= 0) {
        this.ghostSampleTimerMs = 70;
        this.afterimages?.add(0, 0, 0, 2);
      }
      this.integratePhysics(dt);
      return;
    }
    if (spec.passSpeed !== undefined && (this.opponentX - this.x) * this.facing < -2) {
      // Plants the feet and turns to the opponent it has just gone past
      this.facing = this.facing === 1 ? -1 : 1;
      this.vx = 0;
    }

    const isChasing =
      spec.chaseSpeed !== undefined &&
      !this.currentAttack.connected &&
      this.currentAttack.elapsedMs < spec.startupMs + spec.activeMs;
    if (isChasing && spec.chaseSpeed !== undefined && this.isGrounded) {
      this.chaseOpponent(spec, spec.chaseSpeed);
    } else if (this.isGrounded) {
      const inActiveWindow = this.currentAttack.elapsedMs < spec.startupMs + spec.activeMs;
      const friction = inActiveWindow
        ? currentKind === 'slide_attack'
          ? GROUND_FRICTION * 0.24
          : GROUND_FRICTION * 0.42
        : GROUND_FRICTION * 1.1;
      this.applyGroundFriction(dt, friction);
    }

    this.integratePhysics(dt);

    if (this.currentAttack !== null && this.currentAttack.elapsedMs >= totalMs) {
      const finishedKind = this.currentAttack.kind;
      this.currentAttack = null;
      this.isCrouching = false;
      this.followUpFrom = finishedKind;
      this.followUpMs = this.isRaisedLegKick(finishedKind) ? RAISED_LEG_MS : FOLLOW_UP_WINDOW_MS;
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
          this.currentAttack !== null &&
          ATTACK_SPECS[this.currentAttack.kind].air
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
}

/** Which half of the stick a standing strike is on, and how high. Null for air strikes. */
const SPOT_LIST: readonly AimSpot[] = ['hit_high', 'hit_mid', 'hit_low', 'kick_high', 'kick_mid', 'kick_low'];

function sideAndHeight(slot: StrikeSlot): { isKick: boolean; height: 'high' | 'mid' | 'low' } | null {
  if (!(slot in SPOTS)) {
    return null;
  }
  const [side, height] = SPOTS[slot as RightStickSector].split('_');
  return { isKick: side === 'kick', height: height as 'high' | 'mid' | 'low' };
}

function hasAttackIntent(input: InputState): boolean {
  return (
    input.punchJustPressed ||
    input.kickJustPressed ||
    input.specialJustPressed ||
    input.grabJustPressed === true ||
    (input.rightStickAttack ?? null) !== null
  );
}
