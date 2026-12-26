import { CLINCH, GRAPPLE, GRAPPLE_MOVES, KICK_CATCH } from '../data/gameDesign';
import type { ClinchPress, GrappleMove } from '../types';
import type { Fighter } from './Fighter';
import { expDecay, sin } from './math';

export interface GrappleHooks {
  /** Limits a sideways move at walls, crates and the edge of the stage. */
  clampX: (fromX: number, toX: number, feetY: number) => number;
  /** Called at the instant each hit lands. A move's last hit is the one that lets go. */
  onStrike: (attacker: Fighter, victim: Fighter, move: GrappleMove, isLastHit: boolean) => void;
  onClinch: (attacker: Fighter, victim: Fighter, change: 'start' | 'broken') => void;
}

interface ActiveGrapple {
  attacker: Fighter;
  victim: Fighter;
  dir: 1 | -1;
  taps: number;
  sinceTapMs: number;
  move: GrappleMove | null;
  moveMs: number;
  struck: boolean;
  earlyHits: number;
  throwFromX: number;
  throwToX: number;
  /** Path of an attacker who moves during the grapple. */
  attackerFromX: number;
  attackerToX: number;
  floorY: number;
  /** Set when the attacker's style holds on instead of counting taps. */
  clinch: ClinchState | null;
}

interface ClinchState {
  heldMs: number;
  gripMs: number;
  /** What to do as soon as the current knee or elbow is over. */
  next: ClinchPress | null;
}

/** Taps that start a grapple at once, since no move needs more. */
const MOST_TAPS = 3;

/** Where the attacker kneels over a pinned opponent, measured toward the opponent's head. */
const POUND_SEAT_PX = 8;
const POUND_STEP_OFF_PX = 50;

/**
 * Runs close-range grapples. The first tap grabs at once, and the clinch lasts while taps are
 * counted, so one, two and three taps can each lead to a different move from the attacker's style.
 * A Muay Thai fighter holds on instead, and each press is a knee, an elbow or the dump that ends it.
 * Holding grapple and rolling starts a roll throw or a ground and pound, and a block can catch a
 * kick. Separate pairs can grapple at the same time.
 */
export class GrappleSystem {
  private readonly hooks: GrappleHooks;
  private active: ActiveGrapple[] = [];
  private readonly waiting = new Map<Fighter, { taps: number; ms: number }>();

  public constructor(hooks: GrappleHooks) {
    this.hooks = hooks;
  }

  public isInvolved(fighter: Fighter): boolean {
    return this.active.some(({ attacker, victim }) => attacker === fighter || victim === fighter);
  }

  /** The closest opponent this fighter could grab now. */
  public findVictim(attacker: Fighter, fighters: readonly Fighter[]): Fighter | null {
    if (!attacker.canStartGrapple() || this.isInvolved(attacker)) {
      return null;
    }
    const inReach = fighters.filter(
      (other) =>
        other.team !== attacker.team &&
        other.canBeGrabbed() &&
        !this.isInvolved(other) &&
        Math.abs(attacker.x - other.x) <= GRAPPLE.rangePx &&
        Math.abs(attacker.y - other.y) <= 8,
    );
    const distance = (other: Fighter): number => Math.abs(attacker.x - other.x);
    return inReach.reduce<Fighter | null>(
      (best, other) => (best === null || distance(other) < distance(best) ? other : best),
      null,
    );
  }

  /** The closest stunned opponent on the ground that this fighter could get on top of now. */
  public findPoundTarget(attacker: Fighter, fighters: readonly Fighter[]): Fighter | null {
    if (!attacker.canStartGrapple() || this.isInvolved(attacker)) {
      return null;
    }
    const distance = (other: Fighter): number => Math.abs(attacker.x - other.x);
    const inReach = fighters.filter((other) => {
      const seatX = this.poundSeatX(other);
      return (
        other.team !== attacker.team &&
        other.hp > 0 &&
        other.isFloored &&
        !this.isInvolved(other) &&
        distance(other) <= GRAPPLE.poundRangePx &&
        Math.abs(attacker.y - other.y) <= 8 &&
        Math.abs(this.hooks.clampX(attacker.x, seatX, attacker.y) - seatX) < 1
      );
    });
    return inReach.reduce<Fighter | null>(
      (best, other) => (best === null || distance(other) < distance(best) ? other : best),
      null,
    );
  }

  /**
   * Starts moves made by holding grapple and rolling. This must run before fighters move, or the
   * same roll would also dodge or slide.
   */
  public startFromRolls(fighters: readonly Fighter[]): void {
    for (const attacker of fighters) {
      const roll = attacker.grappleRoll;
      if (roll === null) {
        continue;
      }

      const downed = this.findPoundTarget(attacker, fighters);
      // Standing right over the opponent, either direction counts as forward
      if (
        downed &&
        (Math.abs(downed.x - attacker.x) < 24 || Math.sign(downed.x - attacker.x) === roll.dir)
      ) {
        this.startPound(attacker, downed);
        continue;
      }

      const victim = roll.hold === 'after_tap' ? this.findVictim(attacker, fighters) : null;
      if (victim && (victim.x >= attacker.x ? 1 : -1) !== roll.dir) {
        this.startMove(this.grab(attacker, victim, 0), 'roll_throw');
      }
    }
  }

  /** Grabs the foot of a kick that `catcher` is blocking, and throws the kicker back. */
  public tryCatchKick(catcher: Fighter, kicker: Fighter): boolean {
    const isReachable =
      kicker.isGrounded &&
      Math.abs(catcher.y - kicker.y) <= 8 &&
      !this.isInvolved(catcher) &&
      !this.isInvolved(kicker);
    if (isReachable) {
      this.startMove(this.grab(catcher, kicker, 0), 'catch_throw');
      // The pause that follows the catch should already show the foot being held
      catcher.setGrapplePose('catch_throw', 0, 0);
      kicker.setGrapplePose('catch_throw', 0, 0);
    }
    return isReachable;
  }

  public update(dtMs: number, fighters: readonly Fighter[]): void {
    for (const fighter of fighters) {
      this.collectTaps(dtMs, fighter, fighters);
    }
    for (const grapple of [...this.active]) {
      this.advance(grapple, dtMs);
    }
  }

  public cancelAll(): void {
    for (const grapple of [...this.active]) {
      this.cancel(grapple);
    }
    this.waiting.clear();
  }

  /** Lets go of a fighter who is leaving the fight. */
  public release(fighter: Fighter): void {
    for (const grapple of [...this.active]) {
      if (grapple.attacker === fighter || grapple.victim === fighter) {
        this.cancel(grapple);
      }
    }
    this.waiting.delete(fighter);
  }

  private cancel(grapple: ActiveGrapple): void {
    if (!grapple.struck) {
      grapple.victim.y = grapple.floorY;
    }
    grapple.attacker.leaveGrapple();
    grapple.victim.leaveGrapple();
    this.end(grapple);
  }

  private end(grapple: ActiveGrapple): void {
    grapple.attacker.clinchGrip = null;
    this.active = this.active.filter((other) => other !== grapple);
  }

  private collectTaps(dtMs: number, attacker: Fighter, fighters: readonly Fighter[]): void {
    const taps = attacker.takeGrappleTaps();
    if (this.isInvolved(attacker)) {
      const own = this.active.find((grapple) => grapple.attacker === attacker);
      if (taps > 0 && own?.move === null) {
        own.taps += taps;
        own.sinceTapMs = 0;
      }
      return;
    }

    // A tap made just before stepping into range still counts for a moment
    const early = this.waiting.get(attacker);
    const total = taps + (early?.taps ?? 0);
    const ms = taps > 0 ? GRAPPLE.earlyTapMs : (early?.ms ?? 0) - dtMs;
    if (total === 0 || ms <= 0) {
      this.waiting.delete(attacker);
      return;
    }
    const victim = this.findVictim(attacker, fighters);
    if (!victim) {
      this.waiting.set(attacker, { taps: total, ms });
      return;
    }

    const grapple = this.grab(attacker, victim, total);
    if (attacker.styleSpec.grapples === 'clinch') {
      grapple.clinch = { heldMs: 0, gripMs: CLINCH.gripMs, next: null };
      attacker.clinchGrip = 1;
      victim.isInClinch = true;
      this.hooks.onClinch(attacker, victim, 'start');
    }
  }

  private grab(attacker: Fighter, victim: Fighter, taps: number): ActiveGrapple {
    const dir = victim.x >= attacker.x ? 1 : -1;
    return this.begin(attacker, victim, dir, dir === 1 ? -1 : 1, taps);
  }

  private begin(
    attacker: Fighter,
    victim: Fighter,
    dir: 1 | -1,
    victimFacing: 1 | -1,
    taps: number,
  ): ActiveGrapple {
    this.waiting.delete(attacker);
    this.waiting.delete(victim);
    attacker.enterGrapple('grapple', dir);
    victim.enterGrapple('grabbed', victimFacing);
    const grapple: ActiveGrapple = {
      attacker,
      victim,
      dir,
      taps,
      sinceTapMs: 0,
      move: null,
      moveMs: 0,
      struck: false,
      earlyHits: 0,
      throwFromX: victim.x,
      throwToX: victim.x,
      attackerFromX: attacker.x,
      attackerToX: attacker.x,
      floorY: victim.y,
      clinch: null,
    };
    this.active.push(grapple);
    return grapple;
  }

  private startMove(grapple: ActiveGrapple, move: GrappleMove): void {
    grapple.move = move;
    if (GRAPPLE_MOVES[move].isThrow) {
      grapple.attacker.clinchGrip = null;
    }
    // The clinch may have moved them since the grab
    grapple.throwFromX = grapple.victim.x;
    if (move === 'flip') {
      this.aimThrow(grapple, GRAPPLE.throwDistancePx);
    } else if (move === 'clinch_dump') {
      const { attacker, victim, dir } = grapple;
      grapple.throwToX = this.hooks.clampX(
        victim.x,
        attacker.x + dir * GRAPPLE.dumpDistancePx,
        victim.y,
      );
    } else if (move === 'catch_throw') {
      const { attacker, victim, dir } = grapple;
      grapple.throwToX = this.hooks.clampX(
        victim.x,
        attacker.x + dir * KICK_CATCH.throwDistancePx,
        victim.y,
      );
    } else if (move === 'roll_throw') {
      const { attacker, dir } = grapple;
      this.aimThrow(grapple, GRAPPLE.rollThrowDistancePx);
      grapple.attackerFromX = attacker.x;
      grapple.attackerToX = this.hooks.clampX(
        attacker.x,
        attacker.x - dir * GRAPPLE.rollBackPx,
        attacker.y,
      );
    }
  }

  private poundSeatX(victim: Fighter): number {
    return victim.x - victim.facing * POUND_SEAT_PX;
  }

  private startPound(attacker: Fighter, victim: Fighter): void {
    // A fallen fighter's head points away from where they face, and the attacker faces the head
    const grapple = this.begin(attacker, victim, victim.facing === 1 ? -1 : 1, victim.facing, 0);
    grapple.attackerToX = this.poundSeatX(victim);
    this.startMove(grapple, 'ground_pound');
  }

  /** True when the attacker, holding on after a tap, rolls away from the opponent. */
  private isRollingBack({ attacker, dir }: ActiveGrapple): boolean {
    const roll = attacker.grappleRoll;
    return roll !== null && roll.hold === 'after_tap' && roll.dir !== dir;
  }

  private advance(grapple: ActiveGrapple, dtMs: number): void {
    const { attacker, victim } = grapple;
    if (attacker.action !== 'grapple' || (!grapple.struck && victim.action !== 'grabbed')) {
      this.cancel(grapple);
      return;
    }

    if (grapple.clinch && !this.advanceClinch(grapple, grapple.clinch, dtMs)) {
      return;
    }
    if (grapple.move === null) {
      this.pullIntoHold(grapple, dtMs);
      grapple.sinceTapMs += dtMs;
      if (this.isRollingBack(grapple)) {
        this.startMove(grapple, 'roll_throw');
      } else {
        const waitMs =
          attacker.grappleHold === 'after_tap' ? GRAPPLE.maxClinchMs : GRAPPLE.tapWindowMs;
        if (grapple.taps < MOST_TAPS && grapple.sinceTapMs < waitMs) {
          return;
        }
        const { grapples } = attacker.styleSpec;
        if (grapples === 'clinch') {
          return;
        }
        this.startMove(grapple, grapples[Math.min(grapple.taps, MOST_TAPS) - 1]);
      }
    }
    if (grapple.move === null) {
      return;
    }

    const move = grapple.move;
    const spec = GRAPPLE_MOVES[move];
    grapple.moveMs += dtMs;
    const windup = Math.min(1, grapple.moveMs / spec.strikeAtMs);
    const recovery = Math.min(
      1,
      Math.max(0, grapple.moveMs - spec.strikeAtMs) / (spec.durationMs - spec.strikeAtMs),
    );
    attacker.setGrapplePose(move, windup, recovery, grapple.moveMs);
    this.moveAttacker(grapple, windup, recovery);

    if (!grapple.struck) {
      victim.setGrapplePose(move, windup, 0, grapple.moveMs);
      if (move === 'flip' || move === 'roll_throw') {
        // Up and over in an arc, ending lower than standing because the body lands flat
        const height = move === 'flip' ? GRAPPLE.throwHeightPx : GRAPPLE.rollThrowHeightPx;
        victim.x = grapple.throwFromX + (grapple.throwToX - grapple.throwFromX) * windup;
        victim.y = grapple.floorY - sin(Math.PI * windup) * height + 40 * windup * windup * windup;
      }
      if (move === 'clinch_dump') {
        // Yanked off their feet and turned over, low to the ground
        const flight = Math.max(0, windup - 0.35) / 0.65;
        victim.x = grapple.throwFromX + (grapple.throwToX - grapple.throwFromX) * flight;
        victim.y =
          grapple.floorY - sin(Math.PI * flight) * GRAPPLE.dumpHeightPx + 40 * flight * flight * flight;
      }
      if (move === 'catch_throw') {
        this.moveCaughtKicker(grapple, windup);
      }
      const nextEarlyHitMs = spec.earlyStrikesAtMs?.[grapple.earlyHits];
      if (nextEarlyHitMs !== undefined && grapple.moveMs >= nextEarlyHitMs) {
        grapple.earlyHits += 1;
        this.hooks.onStrike(attacker, victim, move, false);
        return;
      }
      if (windup >= 1) {
        grapple.struck = true;
        victim.y = grapple.floorY;
        victim.preventGrabs(GRAPPLE.regrabDelayMs);
        this.hooks.onStrike(attacker, victim, move, true);
      }
    }

    if (grapple.moveMs >= spec.durationMs) {
      attacker.leaveGrapple();
      this.end(grapple);
    }
  }

  /**
   * Runs the clinch until a throw ends it. Knees and elbows return to the hold, and the grip runs
   * out faster the more the held fighter presses.
   *
   * @returns True once a throw has taken over.
   */
  private advanceClinch(grapple: ActiveGrapple, clinch: ClinchState, dtMs: number): boolean {
    const { attacker, victim, dir } = grapple;
    if (grapple.move === 'clinch_dump' || grapple.move === 'roll_throw') {
      return true;
    }
    this.pullIntoHold(grapple, dtMs);
    clinch.heldMs += dtMs;
    clinch.gripMs -= dtMs + victim.takeStruggles() * CLINCH.strugglePressMs;
    clinch.next = attacker.takeClinchPress() ?? clinch.next;
    attacker.clinchGrip = Math.max(0, clinch.gripMs / CLINCH.gripMs);

    if (grapple.move !== null) {
      this.advanceClinchStrike(grapple, grapple.move, dtMs);
      return false;
    }
    if (clinch.gripMs <= 0) {
      this.cancel(grapple);
      attacker.breakAway(dir === 1 ? -1 : 1, CLINCH.breakPushSpeed, CLINCH.breakStaggerMs);
      victim.breakAway(dir, CLINCH.breakPushSpeed, 0);
      victim.preventGrabs(GRAPPLE.regrabDelayMs);
      this.hooks.onClinch(attacker, victim, 'broken');
      return false;
    }
    if (this.isRollingBack(grapple)) {
      this.startMove(grapple, 'roll_throw');
      return true;
    }
    if (clinch.next === 'dump') {
      if (clinch.heldMs < CLINCH.dumpAfterMs) {
        return false;
      }
      this.startMove(grapple, 'clinch_dump');
      return true;
    }
    if (clinch.next !== null) {
      this.startMove(grapple, clinch.next === 'knee' ? 'clinch_knee' : 'clinch_elbow');
      clinch.next = null;
    }
    return false;
  }

  private advanceClinchStrike(grapple: ActiveGrapple, move: GrappleMove, dtMs: number): void {
    const { attacker, victim } = grapple;
    const { strikeAtMs, durationMs } = GRAPPLE_MOVES[move];
    const wasBeforeHit = grapple.moveMs < strikeAtMs;
    grapple.moveMs += dtMs;
    const windup = Math.min(1, grapple.moveMs / strikeAtMs);
    const recovery = Math.min(
      1,
      Math.max(0, grapple.moveMs - strikeAtMs) / (durationMs - strikeAtMs),
    );
    attacker.setGrapplePose(move, windup, recovery, grapple.moveMs);
    victim.setGrapplePose(move, windup, recovery, grapple.moveMs);
    if (wasBeforeHit && windup >= 1) {
      this.hooks.onStrike(attacker, victim, move, false);
    } else if (recovery >= 1) {
      grapple.move = null;
      grapple.moveMs = 0;
      attacker.setGrapplePose(null, 0, 0);
      victim.setGrapplePose(null, 0, 0);
    }
  }

  /** Holds a kicker at leg's length, then sends them flying back the way they came. */
  private moveCaughtKicker(grapple: ActiveGrapple, windup: number): void {
    const { attacker, victim, dir, throwFromX, throwToX, floorY } = grapple;
    const holdX = this.hooks.clampX(throwFromX, attacker.x + dir * KICK_CATCH.holdGapPx, floorY);
    const hold = Math.min(1, windup / KICK_CATCH.holdShare);
    const flight = Math.max(0, windup - KICK_CATCH.holdShare) / (1 - KICK_CATCH.holdShare);
    const heldX = throwFromX + (holdX - throwFromX) * hold;
    victim.x = heldX + (throwToX - heldX) * flight;
    // Like the other throws, this ends lower than standing because the body lands flat
    victim.y = floorY - sin(Math.PI * flight) * KICK_CATCH.throwHeightPx + 40 * flight * flight * flight;
  }

  /** Eases both fighters to arm's length, moving the attacker if the victim is against a wall. */
  private pullIntoHold(grapple: ActiveGrapple, dtMs: number): void {
    const { attacker, victim, dir } = grapple;
    const ease = 1 - expDecay(dtMs / 35);
    const wantedX = victim.x + (attacker.x + dir * (grapple.clinch ? CLINCH.gapPx : GRAPPLE.holdGapPx) - victim.x) * ease;
    victim.x = this.hooks.clampX(victim.x, wantedX, victim.y);
    const shortfall = wantedX - victim.x;
    if (Math.abs(shortfall) > 0.5) {
      attacker.x = this.hooks.clampX(attacker.x, attacker.x - shortfall, attacker.y);
    }
  }

  /** Slides the attacker back under a roll throw, or onto a pinned opponent and off again. */
  private moveAttacker(grapple: ActiveGrapple, windup: number, recovery: number): void {
    const { attacker, victim, attackerFromX, attackerToX } = grapple;
    if (grapple.move === 'roll_throw') {
      attacker.x = attackerFromX + (attackerToX - attackerFromX) * windup;
    } else if (grapple.move === 'ground_pound') {
      const mount = Math.min(1, grapple.moveMs / GRAPPLE.poundMountMs);
      const side = attackerFromX >= victim.x ? 1 : -1;
      const wantedX =
        recovery > 0
          ? attackerToX + (victim.x + side * POUND_STEP_OFF_PX - attackerToX) * recovery
          : attackerFromX + (attackerToX - attackerFromX) * mount;
      attacker.x = this.hooks.clampX(attacker.x, wantedX, attacker.y);
    }
  }

  /** Throws behind the attacker, or back in front when there's no room behind. */
  private aimThrow(grapple: ActiveGrapple, distancePx: number): void {
    const { attacker, victim, dir } = grapple;
    const behind = this.hooks.clampX(attacker.x, attacker.x - dir * distancePx, attacker.y);
    const hasRoom = Math.abs(behind - attacker.x) >= distancePx * 0.7;
    grapple.throwFromX = victim.x;
    grapple.throwToX = hasRoom
      ? behind
      : this.hooks.clampX(victim.x, attacker.x + dir * distancePx, victim.y);
  }
}
