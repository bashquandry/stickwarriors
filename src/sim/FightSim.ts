import { GRAPPLE_MOVES, isGroundMove, PERFECT_BLOCK } from '../data/gameDesign';
import {
  penaltyForDamage,
  pointsForHit,
  pointsForSuccessfulBlock,
} from '../progression/CombatPoints';
import type { AttackBox, AttackKind, GrappleMove, InputState, ItemSpawn, StageConfig } from '../types';
import { ATTACK_SPECS } from './attackSpecs';
import { Fighter, type FighterOptions, type HitResult } from './Fighter';
import { STEPS_PER_SEC, STEP_SEC } from './FixedStepper';
import { chestOfFallen, GrappleSystem } from './GrappleSystem';
import { neutralInput } from './input';
import { clamp } from './math';
import type { PropSpec } from '../data/places';
import { Obstacles, type PropHit } from './Obstacles';
import { Pickups, type Pickup } from './Pickups';

/** The furthest apart fighters can get, so a camera can always show all of them. */
export const MAX_SEPARATION = 1040;

const STAGE_INNER_MARGIN = 50;
const FIGHTER_COLLISION_HALF_WIDTH = 18;
/** How fast a helpless fighter has to move to break a desk: 210 px a second. */
const CRASH_PX_PER_STEP = 3.5;
const MIN_BODY_GAP = 38;
const SPEED_BOOST_MS = 6500;
/** How far past a strike's reach a blocking fighter starts shaping its guard. */
const GUARD_READ_PX = 60;

/** Things that happened during a step, for effects, sound and scoring. */
export type FightEvent =
  | {
      type: 'strike';
      attacker: Fighter;
      defender: Fighter;
      attack: AttackBox;
      result: HitResult;
      heavy: boolean;
      x: number;
      y: number;
    }
  | {
      type: 'grapple';
      attacker: Fighter;
      victim: Fighter;
      move: GrappleMove;
      /** False for the earlier hits of a move that lands several. */
      isLastHit: boolean;
      result: HitResult;
      x: number;
      y: number;
    }
  /** A blocked kick or punch was caught. The takedown that follows is a 'grapple' event. */
  | { type: 'caught'; catcher: Fighter; target: Fighter; x: number; y: number }
  /** A boxer's perfect block put the puncher off balance. */
  | { type: 'parried'; defender: Fighter; attacker: Fighter; x: number; y: number }
  /** Someone was locked in a hold, or got out of one. */
  | { type: 'hold'; attacker: Fighter; victim: Fighter; change: 'start' | 'broken' }
  | { type: 'prop'; fighter: Fighter; hit: PropHit }
  | { type: 'pickup'; fighter: Fighter; pickup: Pickup };

interface Strike {
  attacker: Fighter;
  defender: Fighter;
  attack: AttackBox;
  /** Where the strike meets the body. */
  x: number;
  y: number;
}

export interface FightSimOptions {
  /** Source of chance, in [0, 1). Pass a seeded one to make a fight repeatable. */
  random?: () => number;
  maxSeparation?: number;
  /** What stands on the stage. Left out, it is the basketball court's bench and crate. */
  props?: readonly PropSpec[];
}

/**
 * The rules of a fight between any number of fighters. It knows nothing about drawing, screens
 * or real time: each call to step() moves the fight on by STEP_SEC. The same inputs and the same
 * source of chance always give the same fight.
 */
export class FightSim {
  public readonly stage: StageConfig;
  public readonly fighters: Fighter[] = [];
  public readonly obstacles: Obstacles;
  public readonly pickups = new Pickups();

  private readonly random: () => number;
  private readonly maxSeparation: number;
  private readonly grapples: GrappleSystem;
  private events: FightEvent[] = [];
  private stepCount = 0;
  private hitstopSec = 0;

  public constructor(stage: StageConfig, options: FightSimOptions = {}) {
    this.stage = stage;
    this.random = options.random ?? Math.random;
    this.maxSeparation = options.maxSeparation ?? MAX_SEPARATION;
    this.obstacles = new Obstacles(stage, options.props);
    this.grapples = new GrappleSystem({
      random: this.random,
      clampX: (fromX, toX, feetY) =>
        clamp(
          this.obstacles.clampHorizontal(fromX, toX, feetY, FIGHTER_COLLISION_HALF_WIDTH),
          stage.worldLeft + 24,
          stage.worldRight - 24,
        ),
      onStrike: (attacker, victim, move, isLastHit, floorStunMs) =>
        this.landGrapple(attacker, victim, move, isLastHit, floorStunMs),
      onHold: (attacker, victim, change) =>
        this.events.push({ type: 'hold', attacker, victim, change }),
    });
  }

  /** Time since the fight began. It keeps running through hitstop. */
  public get timeMs(): number {
    return (this.stepCount * 1000) / STEPS_PER_SEC;
  }

  /** True during the short pause that gives a hit its weight. */
  public get isFrozen(): boolean {
    return this.hitstopSec > 0;
  }

  public addFighter(options: FighterOptions): Fighter {
    if (this.fighters.some((fighter) => fighter.id === options.id)) {
      throw new Error(`Fighter "${options.id}" is already in the fight`);
    }
    const fighter = new Fighter(this.stage, options, this.random);
    this.fighters.push(fighter);
    return fighter;
  }

  public removeFighter(fighter: Fighter): void {
    const index = this.fighters.indexOf(fighter);
    if (index >= 0) {
      this.grapples.release(fighter);
      this.fighters.splice(index, 1);
    }
  }

  /** Returns what happened since the last call. */
  public takeEvents(): FightEvent[] {
    const events = this.events;
    this.events = [];
    return events;
  }

  public freeze(seconds: number): void {
    this.hitstopSec = Math.max(this.hitstopSec, seconds);
  }

  /** Clears the stage for a new round. Fighters are placed separately, with Fighter.reset(). */
  public resetStage(): void {
    this.grapples.cancelAll();
    this.hitstopSec = 0;
    this.events = [];
    this.obstacles.reset();
    this.pickups.clear();
  }

  public cancelGrapples(): void {
    this.grapples.cancelAll();
  }

  /**
   * The closest opponent still standing, or the closest one at all when none are.
   *
   * @param isInPlace Leaves out opponents whose position doesn't pass.
   */
  public nearestOpponent(self: Fighter, isInPlace?: (x: number) => boolean): Fighter | null {
    let best: Fighter | null = null;
    for (const other of this.fighters) {
      if (other.team === self.team || (isInPlace && !isInPlace(other.x))) {
        continue;
      }
      if (best === null) {
        best = other;
        continue;
      }
      const isStanding = other.hp > 0;
      const isBestStanding = best.hp > 0;
      if (
        isStanding === isBestStanding
          ? Math.abs(other.x - self.x) < Math.abs(best.x - self.x)
          : isStanding
      ) {
        best = other;
      }
    }
    return best;
  }

  /** Who a fighter turns to. An auto combo stays with whoever is in front, even in a crowd. */
  private targetOf(self: Fighter): Fighter | null {
    return (
      (self.autoCombo && this.nearestOpponent(self, (x) => (x - self.x) * self.facing > 0)) ??
      this.nearestOpponent(self)
    );
  }

  /** True when this fighter could grab someone now, or get on top of someone stunned. */
  public canGrab(fighter: Fighter): boolean {
    return (
      this.grapples.findVictim(fighter, this.fighters) !== null ||
      this.grapples.findPoundTarget(fighter, this.fighters) !== null
    );
  }

  /**
   * Advances the fight by one step.
   *
   * @param inputs Controls by fighter id. A fighter with no entry stands still.
   * @param isLive False between rounds: fighters keep moving but ignore input and can't be hurt.
   */
  public step(inputs: ReadonlyMap<string, InputState>, isLive = true): void {
    this.stepCount += 1;
    for (const fighter of this.fighters) {
      fighter.prevX = fighter.x;
      fighter.prevY = fighter.y;
    }
    this.pickups.step(STEP_SEC, this.timeMs);

    if (this.isFrozen) {
      if (isLive) {
        for (const fighter of this.fighters) {
          const input = inputs.get(fighter.id);
          if (input) {
            fighter.rememberAttackInput(input);
          }
        }
      }
      this.hitstopSec = Math.max(0, this.hitstopSec - STEP_SEC);
      return;
    }

    const inputOf = (fighter: Fighter): InputState =>
      (isLive ? inputs.get(fighter.id) : undefined) ?? neutralInput();
    // When two fighters grab each other, or reach for one item, on the same step, only one can
    // have it. Taking turns at going first keeps that fair, whoever joined the fight first.
    const turnOrder = this.stepCount % 2 === 0 ? this.fighters : this.fighters.toReversed();
    // Everyone reacts to where opponents were before the step, so moving first is no advantage
    const opponentXs = this.fighters.map((fighter) => this.targetOf(fighter)?.x);
    this.fighters.forEach((fighter, i) => {
      this.moveFighter(fighter, inputOf(fighter), opponentXs[i]);
    });
    this.separateBodies();
    this.limitSpread();

    if (!isLive) {
      return;
    }
    this.grapples.update(STEP_SEC * 1000, turnOrder);
    for (const fighter of this.fighters) {
      this.shapeGuard(fighter);
    }
    for (const fighter of turnOrder) {
      this.strikeProp(fighter);
      this.crashIntoProp(fighter);
    }
    for (const fighter of turnOrder) {
      this.collectPickup(fighter);
    }
    this.landStrikes();
  }

  private moveFighter(fighter: Fighter, input: InputState, nearestX: number | undefined): void {
    const prevX = fighter.x;
    const prevY = fighter.y;
    const wasAirborne = !fighter.isGrounded;
    const findSupport = (): number | null =>
      this.obstacles.getSupportY(fighter.x, FIGHTER_COLLISION_HALF_WIDTH, prevY, fighter.y);

    fighter.supportY = findSupport();
    // With nobody to face, fighters look where they are going
    const opponentX = nearestX ?? fighter.x + input.moveX * 100;
    fighter.update(STEP_SEC, this.timeMs, input, opponentX);
    fighter.x = this.obstacles.clampHorizontal(
      prevX,
      fighter.x,
      fighter.y,
      FIGHTER_COLLISION_HALF_WIDTH,
    );

    fighter.supportY = findSupport();
    if (
      fighter.supportY !== null &&
      prevY <= fighter.supportY + 14 &&
      fighter.y >= fighter.supportY &&
      fighter.vy >= 0
    ) {
      fighter.y = fighter.supportY;
      fighter.vy = 0;
      fighter.isGrounded = true;
    }
    if (wasAirborne && fighter.isGrounded && (fighter.action === 'knockdown' || fighter.action === 'ko')) {
      this.dentCar(fighter);
    }
  }

  /** A car gives a little under anyone slammed onto it. */
  private dentCar(fighter: Fighter): void {
    const hit = this.obstacles.dent(fighter.x, fighter.y, fighter.vx >= 0 ? 1 : -1, this.timeMs);
    if (hit) {
      this.reportPropHit(fighter, hit);
    }
  }

  /**
   * Gently pushes overlapping fighters apart so bodies don't stack on one spot, while still
   * letting dodges, rolls, backflips and cartwheels pass through. A slip doesn't.
   */
  private separateBodies(): void {
    const isSolid = (fighter: Fighter): boolean =>
      (fighter.action !== 'dodge' || fighter.styleSpec.slips === true) &&
      fighter.action !== 'roll' &&
      fighter.action !== 'backflip' &&
      fighter.action !== 'ko' &&
      !fighter.isPassingBy &&
      !this.grapples.isInvolved(fighter);

    const startXs = this.fighters.map((fighter) => fighter.x);
    for (let i = 0; i < this.fighters.length; i++) {
      for (let j = i + 1; j < this.fighters.length; j++) {
        const a = this.fighters[i];
        const b = this.fighters[j];
        const dx = b.x - a.x;
        const absDx = Math.abs(dx);
        if (
          absDx >= MIN_BODY_GAP ||
          Math.abs(a.y - b.y) >= 115 ||
          !isSolid(a) ||
          !isSolid(b)
        ) {
          continue;
        }
        const dir = absDx > 0.01 ? (dx > 0 ? 1 : -1) : a.facing;
        const overlap = MIN_BODY_GAP - absDx;
        const push = Math.min(overlap * 0.5, 420 * STEP_SEC + overlap * 0.3);
        a.x -= dir * push;
        b.x += dir * push;
      }
    }
    this.fighters.forEach((fighter, i) => {
      fighter.x = this.obstacles.clampHorizontal(
        startXs[i],
        fighter.x,
        fighter.y,
        FIGHTER_COLLISION_HALF_WIDTH,
      );
    });
  }

  /** Keeps fighters on the stage, and no further apart than the camera can show. */
  private limitSpread(): void {
    const minX = this.stage.worldLeft + STAGE_INNER_MARGIN;
    const maxX = this.stage.worldRight - STAGE_INNER_MARGIN;
    for (const fighter of this.fighters) {
      fighter.x = clamp(fighter.x, minX, maxX);
    }

    // Pulling in the outermost pair can leave someone else outermost, so repeat for each fighter
    for (let pass = 1; pass < this.fighters.length; pass++) {
      const left = this.fighters.reduce((best, f) => (f.x < best.x ? f : best));
      const right = this.fighters.reduce((best, f) => (f.x > best.x ? f : best));
      const excess = right.x - left.x - this.maxSeparation;
      if (excess <= 0) {
        return;
      }
      // Whoever is moving away gives up the most ground
      const leftOutward = Math.max(0, -left.vx);
      const rightOutward = Math.max(0, right.vx);
      const totalOutward = leftOutward + rightOutward;
      const leftShare = totalOutward > 0.001 ? leftOutward / totalOutward : 0.5;
      left.x += excess * leftShare;
      right.x -= excess * (1 - leftShare);
    }
  }

  private strikeProp(attacker: Fighter): void {
    const attack = attacker.getActiveAttackBox();
    const hit = attack && this.obstacles.hitTest(attack, this.timeMs);
    if (hit) {
      this.reportPropHit(attacker, hit);
    }
  }

  /** Someone knocked or thrown hard enough goes through what is in the way. */
  private crashIntoProp(fighter: Fighter): void {
    const { action, x, y, prevX, prevY } = fighter;
    const isHelpless = action === 'hitstun' || action === 'knockdown' || action === 'grabbed' || action === 'ko';
    if (!isHelpless || Math.abs(x - prevX) + Math.abs(y - prevY) < CRASH_PX_PER_STEP) {
      return;
    }
    const hit = this.obstacles.crash(x, y, FIGHTER_COLLISION_HALF_WIDTH, x >= prevX ? 1 : -1, this.timeMs);
    if (hit) {
      this.reportPropHit(fighter, hit);
    }
  }

  private reportPropHit(fighter: Fighter, hit: PropHit): void {
    if (hit.drop) {
      this.pickups.spawn(hit.drop);
    }
    this.events.push({ type: 'prop', fighter, hit });
  }

  private collectPickup(fighter: Fighter): void {
    const hurt = fighter.getHurtBox();
    const pickup = hurt && this.pickups.collect(hurt);
    if (!pickup) {
      return;
    }
    this.useItem(fighter, pickup.kind);
    this.events.push({ type: 'pickup', fighter, pickup });
  }

  private useItem(fighter: Fighter, kind: ItemSpawn['kind']): void {
    switch (kind) {
      case 'special_charge':
        fighter.storedSpecials += 1;
        break;
      case 'speed_boost':
        fighter.applySpeedBoost(SPEED_BOOST_MS);
        break;
    }
  }

  private landGrapple(
    attacker: Fighter,
    victim: Fighter,
    move: GrappleMove,
    isLastHit: boolean,
    floorStunMs?: number,
  ): void {
    const spec = GRAPPLE_MOVES[move];
    const isTakedown = move === 'catch_throw' || move === 'arm_drag';
    const { x, y } = grappleHitPoint(attacker, victim, move);
    const result = victim.receiveHit(
      {
        x,
        y,
        width: 1,
        height: 1,
        kind: move,
        aimZone: 'mid',
        damage: attacker.landGrappleMove(move),
        knockbackX: spec.knockbackX,
        knockbackY: spec.knockbackY,
        hitstunMs: spec.hitstunMs,
        stunDamage: spec.stunDamage,
        floorStunMs: floorStunMs ?? (isTakedown ? attacker.styleSpec.takedownStunMs : spec.floorStunMs),
        stumble: spec.stumble,
        knocksDown: spec.knocksDown,
        pinned: !isLastHit,
      },
      // From the feet, so the body stays lying the same way when the attacker is right on top
      isGroundMove(move) ? victim.x + victim.facing * 10 : attacker.x,
    );
    attacker.addCombatPoints(spec.combatPoints);
    victim.addCombatPoints(-penaltyForDamage(result.damageDealt));
    this.freeze(spec.isThrow ? 0.09 : isLastHit ? 0.055 : 0.03);
    this.events.push({ type: 'grapple', attacker, victim, move, isLastHit, result, x, y });
    if (isGroundMove(move) && isLastHit) {
      this.dentCar(victim);
    }
  }

  /**
   * Lands every strike that reaches someone on this step. All of them are found before any lands,
   * so when two fighters hit each other at the same instant, both strikes count.
   */
  private landStrikes(): void {
    const strikes = this.fighters
      .map((fighter) => this.findStrike(fighter))
      .filter((strike) => strike !== null)
      .filter((strike) => !this.tryTakeDown(strike) && !this.tryCatchKick(strike));

    // Each stage finishes for everyone before the next, so no fighter's turn comes first
    for (const { attacker } of strikes) {
      attacker.markAttackConnected();
    }
    const combos = strikes.map(({ attacker }) => attacker.comboCount);
    const landed = strikes
      .map((strike, i) => ({
        ...strike,
        combo: combos[i],
        result: strike.defender.receiveHit(strike.attack, strike.attacker.x),
      }))
      // A teammate's strike on the same step may have knocked them out first
      .filter(({ result }) => result.landed || result.blocked);

    for (const { attacker, defender, attack, combo, result } of landed) {
      if (!attack.combo) {
        attacker.addCombatPoints(pointsForHit(attack.kind, combo, result.blocked));
      }
      if (result.blocked) {
        defender.addCombatPoints(pointsForSuccessfulBlock());
      }
    }
    for (const { attacker, defender, attack, result, x, y } of landed) {
      const heavy = attack.damage >= 10 || ATTACK_SPECS[attack.kind].damage >= 10;
      attacker.noteStrikeResult(!result.blocked);
      if (result.blocked) {
        // An automatic block goes up too late to have seen it coming
        if (result.autoBlocked) {
          defender.readyGuard(attack.kind);
        }
        if (result.guardBroken) {
          this.freeze(0.08);
        }
        if (!result.autoBlocked && defender.styleSpec.hasIronArms && ATTACK_SPECS[attack.kind].limb === 'arm') {
          attacker.numbArm();
          result.numbedAttacker = true;
        }
      } else {
        defender.addCombatPoints(-penaltyForDamage(result.damageDealt));
        this.freeze(result.stunned ? 0.095 : attack.combo === 'finisher' ? 0.14 : heavy ? 0.052 : 0.022);
      }
      this.events.push({ type: 'strike', attacker, defender, attack, result, heavy, x, y });
    }
  }

  /** Turns a block toward the closest strike on its way, so it is drawn meeting it. */
  private shapeGuard(defender: Fighter): void {
    if (defender.action !== 'block') {
      return;
    }
    let closest: AttackKind | null = null;
    let closestDistance = Infinity;
    for (const attacker of this.fighters) {
      const kind = attacker.team === defender.team ? undefined : attacker.currentAttack?.kind;
      if (kind === undefined || attacker.hasConnectedCurrentAttack()) {
        continue;
      }
      const { reach, startupMs, activeMs } = ATTACK_SPECS[kind];
      const distance = Math.abs(attacker.x - defender.x);
      const isOver = attacker.isGrounded && attacker.currentAttack!.elapsedMs > startupMs + activeMs;
      if (!isOver && distance < reach + GUARD_READ_PX && distance < closestDistance) {
        closest = kind;
        closestDistance = distance;
      }
    }
    if (closest) {
      defender.readyGuard(closest);
    }
  }

  /** The closest opponent an active strike reaches. Each strike hits one fighter. */
  private findStrike(attacker: Fighter): Strike | null {
    const attack = attacker.hasConnectedCurrentAttack() ? null : attacker.getActiveAttackBox();
    if (!attack) {
      return null;
    }

    let closest: Strike | null = null;
    let closestDistance = Infinity;
    for (const defender of this.fighters) {
      const hurt = defender.team === attacker.team ? null : defender.getHurtBox();
      if (!hurt) {
        continue;
      }
      const left = Math.max(attack.x, hurt.x);
      const right = Math.min(attack.x + attack.width, hurt.x + hurt.width);
      const top = Math.max(attack.y, hurt.y);
      const bottom = Math.min(attack.y + attack.height, hurt.y + hurt.height);
      const distance = Math.abs(defender.x - attacker.x);
      if (left < right && top < bottom && distance < closestDistance) {
        closest = { attacker, defender, attack, x: (left + right) * 0.5, y: (top + bottom) * 0.5 };
        closestDistance = distance;
      }
    }
    return closest;
  }

  /**
   * A perfect block grabs whatever it was hit with and takes the attacker to the ground. A boxer's
   * only puts them off balance.
   */
  private tryTakeDown({ attacker, defender, attack, x, y }: Strike): boolean {
    if (!defender.isPerfectBlock(attacker.strikeMs)) {
      return false;
    }
    defender.addCombatPoints(PERFECT_BLOCK.combatPoints);
    this.freeze(0.08);
    if (defender.styleSpec.fistsOnly) {
      attacker.loseBalance(PERFECT_BLOCK.boxingOpenMs);
      this.events.push({ type: 'parried', defender, attacker, x, y });
      return true;
    }
    this.grapples.takeDown(defender, attacker, ATTACK_SPECS[attack.kind].limb);
    this.events.push({ type: 'caught', catcher: defender, target: attacker, x, y });
    return true;
  }

  private tryCatchKick({ attacker, defender, attack, x, y }: Strike): boolean {
    const isCaught =
      defender.canCatchKick(attack.kind) &&
      this.random() < defender.styleSpec.kickCatchChance &&
      this.grapples.tryCatchKick(defender, attacker);
    if (isCaught) {
      this.freeze(0.07);
      this.events.push({ type: 'caught', catcher: defender, target: attacker, x, y });
    }
    return isCaught;
  }
}

function grappleHitPoint(
  attacker: Fighter,
  victim: Fighter,
  move: GrappleMove,
): { x: number; y: number } {
  switch (move) {
    case 'suplex':
    case 'hip_throw':
    case 'pull_trip':
    case 'leg_throw':
    case 'wrist_throw':
    case 'clinch_dump':
    case 'roll_throw':
    case 'trip':
    case 'catch_throw':
    case 'arm_drag':
      return { x: victim.x, y: victim.y - 12 };
    case 'ground_pound':
    case 'down_punch':
    case 'head_smash':
      // The head of someone lying down
      return { x: victim.x - victim.facing * 47, y: victim.y - 28 };
    case 'ground_stomp':
      return { x: chestOfFallen(victim), y: victim.y - 24 };
    case 'headbutt':
    case 'palm_strike':
    case 'face_knee':
    case 'elbow_spike':
    case 'chin_kick':
      return { x: (attacker.x + victim.x) * 0.5, y: victim.y - 114 };
    case 'shove':
    case 'spin_pull':
      return { x: (attacker.x + victim.x) * 0.5, y: victim.y - 92 };
    case 'clinch_elbow':
      return { x: (attacker.x + victim.x) * 0.5 + attacker.facing * 6, y: victim.y - 112 };
    case 'gut_punch':
    case 'knee':
    case 'clinch_knee':
      return { x: (attacker.x + victim.x) * 0.5, y: victim.y - 74 };
  }
}
