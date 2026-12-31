import { ARM_DRAG, GRAPPLE, GRAPPLE_MOVES, HOLD, KICK_CATCH } from '../data/gameDesign';
import type { AimSpot, GrappleMove } from '../types';
import type { Fighter } from './Fighter';
import { expDecay, sin } from './math';

export interface GrappleHooks {
  /** Limits a sideways move at walls, crates and the edge of the stage. */
  clampX: (fromX: number, toX: number, feetY: number) => number;
  /** Called at the instant each hit lands. A move's last hit is the one that lets go. */
  onStrike: (attacker: Fighter, victim: Fighter, move: GrappleMove, isLastHit: boolean) => void;
  onHold: (attacker: Fighter, victim: Fighter, change: 'start' | 'broken') => void;
}

interface ActiveGrapple {
  attacker: Fighter;
  victim: Fighter;
  dir: 1 | -1;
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
  /** Height the victim was caught at, which is above floorY for air attacks. */
  caughtY: number;
  /** Set while the attacker is holding on and choosing moves. */
  hold: HoldState | null;
}

interface HoldState {
  heldMs: number;
  gripMs: number;
  /** What to do as soon as the current move is over. */
  next: AimSpot | null;
  /** A move that ends the hold has taken over. */
  isOver: boolean;
}

/** Where the attacker stands for each ground move, measured toward the fallen opponent's head. */
const GROUND_SEAT_PX = { ground_pound: 8, down_punch: -16 } as const;
const POUND_STEP_OFF_PX = 50;

/**
 * Runs close-range grapples. A grab holds the opponent, and then each of six choices is a different
 * move from the attacker's style. Some go back to the hold afterwards and others end it. The grip
 * runs out by itself, and sooner if the held fighter keeps pressing.
 * Next to an opponent stunned on the ground, a grab hits them there instead. A block can also catch
 * a kick or a punch. Separate pairs can grapple at the same time.
 */
export class GrappleSystem {
  private readonly hooks: GrappleHooks;
  private active: ActiveGrapple[] = [];
  private readonly waiting = new Map<Fighter, number>();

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
      const seatX = this.groundSeatX(attacker, other);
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

  /** Grabs the foot of a kick that `catcher` is blocking, and throws the kicker back. */
  public tryCatchKick(catcher: Fighter, kicker: Fighter): boolean {
    const isReachable =
      kicker.isGrounded &&
      Math.abs(catcher.y - kicker.y) <= 8 &&
      !this.isInvolved(catcher) &&
      !this.isInvolved(kicker);
    if (isReachable) {
      this.startMove(this.grab(catcher, kicker), 'catch_throw');
      // The pause that follows the catch should already show the foot being held
      catcher.setGrapplePose('catch_throw', 0, 0);
      kicker.setGrapplePose('catch_throw', 0, 0);
    }
    return isReachable;
  }

  /** Takes hold of a strike met by a perfect block, even one from the air, and takes them down. */
  public takeDown(blocker: Fighter, striker: Fighter, limb: 'arm' | 'leg'): void {
    const grapple = this.grab(blocker, striker);
    const move = limb === 'leg' ? 'catch_throw' : 'arm_drag';
    grapple.floorY = blocker.y;
    this.startMove(grapple, move);
    blocker.setGrapplePose(move, 0, 0);
    striker.setGrapplePose(move, 0, 0);
  }

  public update(dtMs: number, fighters: readonly Fighter[]): void {
    for (const fighter of fighters) {
      this.collectGrabs(dtMs, fighter, fighters);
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
    grapple.attacker.holdGrip = null;
    this.active = this.active.filter((other) => other !== grapple);
  }

  private collectGrabs(dtMs: number, attacker: Fighter, fighters: readonly Fighter[]): void {
    const pressed = attacker.takeGrabPress();
    if (this.isInvolved(attacker)) {
      const own = this.active.find((grapple) => grapple.attacker === attacker);
      if (pressed && own?.hold?.isOver) {
        this.waiting.set(attacker, GRAPPLE.followDownMs);
      }
      return;
    }

    // A press made just before stepping into range still counts for a moment
    const ms = pressed ? GRAPPLE.earlyTapMs : (this.waiting.get(attacker) ?? 0) - dtMs;
    this.waiting.delete(attacker);
    if (ms <= 0) {
      return;
    }
    const downed = this.findPoundTarget(attacker, fighters);
    const victim = downed ? null : this.findVictim(attacker, fighters);
    if (downed) {
      this.startGroundMove(attacker, downed);
    } else if (victim) {
      this.grab(attacker, victim).hold = {
        heldMs: 0,
        gripMs: attacker.styleSpec.gripMs,
        next: null,
        isOver: false,
      };
      attacker.holdGrip = 1;
      victim.heldBy = attacker.style;
      this.hooks.onHold(attacker, victim, 'start');
    } else {
      this.waiting.set(attacker, ms);
    }
  }

  private grab(attacker: Fighter, victim: Fighter): ActiveGrapple {
    const dir = victim.x >= attacker.x ? 1 : -1;
    return this.begin(attacker, victim, dir, dir === 1 ? -1 : 1);
  }

  private begin(
    attacker: Fighter,
    victim: Fighter,
    dir: 1 | -1,
    victimFacing: 1 | -1,
  ): ActiveGrapple {
    this.waiting.delete(attacker);
    this.waiting.delete(victim);
    attacker.enterGrapple('grapple', dir);
    victim.enterGrapple('grabbed', victimFacing);
    const grapple: ActiveGrapple = {
      attacker,
      victim,
      dir,
      move: null,
      moveMs: 0,
      struck: false,
      earlyHits: 0,
      throwFromX: victim.x,
      throwToX: victim.x,
      attackerFromX: attacker.x,
      attackerToX: attacker.x,
      floorY: victim.y,
      caughtY: victim.y,
      hold: null,
    };
    this.active.push(grapple);
    return grapple;
  }

  private startMove(grapple: ActiveGrapple, move: GrappleMove): void {
    grapple.move = move;
    if (grapple.hold && !GRAPPLE_MOVES[move].keepsHold) {
      grapple.hold.isOver = true;
      grapple.attacker.holdGrip = null;
    }
    // The hold may have moved them since the grab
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
    } else if (move === 'catch_throw' || move === 'arm_drag') {
      const { attacker, victim, dir } = grapple;
      const distance = move === 'arm_drag' ? ARM_DRAG.landDistancePx : KICK_CATCH.throwDistancePx;
      grapple.throwToX = this.hooks.clampX(
        victim.x,
        attacker.x + dir * distance,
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

  private groundSeatX(attacker: Fighter, victim: Fighter): number {
    return victim.x - victim.facing * GROUND_SEAT_PX[attacker.styleSpec.groundMove];
  }

  private startGroundMove(attacker: Fighter, victim: Fighter): void {
    // A fallen fighter's head points away from where they face, and the attacker faces the head
    const grapple = this.begin(attacker, victim, victim.facing === 1 ? -1 : 1, victim.facing);
    grapple.attackerToX = this.groundSeatX(attacker, victim);
    this.startMove(grapple, attacker.styleSpec.groundMove);
  }

  private advance(grapple: ActiveGrapple, dtMs: number): void {
    const { attacker, victim } = grapple;
    if (attacker.action !== 'grapple' || (!grapple.struck && victim.action !== 'grabbed')) {
      this.cancel(grapple);
      return;
    }

    if (grapple.hold && !grapple.hold.isOver) {
      this.advanceHold(grapple, grapple.hold, dtMs);
      return;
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
      if (move === 'trip') {
        // The legs go out from under them, and they drop almost on the spot
        const fall = Math.max(0, windup - 0.45) / 0.55;
        victim.y = grapple.floorY - sin(Math.PI * fall) * 12 + 40 * fall * fall * fall;
      }
      if (move === 'clinch_dump') {
        // Yanked off their feet and turned over, low to the ground
        const flight = Math.max(0, windup - 0.35) / 0.65;
        victim.x = grapple.throwFromX + (grapple.throwToX - grapple.throwFromX) * flight;
        victim.y =
          grapple.floorY - sin(Math.PI * flight) * GRAPPLE.dumpHeightPx + 40 * flight * flight * flight;
      }
      if (move === 'catch_throw') {
        this.moveCaught(grapple, windup, KICK_CATCH.holdGapPx, KICK_CATCH.holdShare, KICK_CATCH.throwHeightPx);
      }
      if (move === 'arm_drag') {
        this.moveCaught(grapple, windup, ARM_DRAG.landDistancePx, ARM_DRAG.holdShare, ARM_DRAG.heightPx);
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
   * Runs the hold until a move ends it. The grip runs out faster the more the held fighter presses.
   */
  private advanceHold(grapple: ActiveGrapple, hold: HoldState, dtMs: number): void {
    const { attacker, victim, dir } = grapple;
    this.pullIntoHold(grapple, dtMs);
    hold.heldMs += dtMs;
    hold.gripMs -= dtMs + victim.takeStruggles() * HOLD.strugglePressMs;
    hold.next = attacker.takeHoldPress() ?? hold.next;
    attacker.holdGrip = Math.max(0, hold.gripMs / attacker.styleSpec.gripMs);

    if (grapple.move !== null) {
      this.advanceHeldStrike(grapple, grapple.move, dtMs);
      return;
    }
    if (hold.gripMs <= 0) {
      this.cancel(grapple);
      attacker.breakAway(dir === 1 ? -1 : 1, HOLD.breakPushSpeed, HOLD.breakStaggerMs);
      victim.breakAway(dir, HOLD.breakPushSpeed, 0);
      victim.preventGrabs(GRAPPLE.regrabDelayMs);
      this.hooks.onHold(attacker, victim, 'broken');
      return;
    }
    if (hold.next === null) {
      return;
    }
    const move = attacker.styleSpec.grapples[hold.next];
    if (GRAPPLE_MOVES[move].isThrow && hold.heldMs < HOLD.throwAfterMs) {
      return;
    }
    hold.next = null;
    this.startMove(grapple, move);
  }

  private advanceHeldStrike(grapple: ActiveGrapple, move: GrappleMove, dtMs: number): void {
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

  /** Holds someone at arm's or leg's length, then sends them over onto the ground. */
  private moveCaught(
    grapple: ActiveGrapple,
    windup: number,
    holdGapPx: number,
    holdShare: number,
    heightPx: number,
  ): void {
    const { attacker, victim, dir, throwFromX, throwToX, floorY, caughtY } = grapple;
    const holdX = this.hooks.clampX(throwFromX, attacker.x + dir * holdGapPx, floorY);
    const hold = Math.min(1, windup / holdShare);
    const flight = Math.max(0, windup - holdShare) / (1 - holdShare);
    const heldX = throwFromX + (holdX - throwFromX) * hold;
    victim.x = heldX + (throwToX - heldX) * flight;
    // Like the other throws, this ends lower than standing because the body lands flat
    const heldY = floorY + (caughtY - floorY) * (1 - hold);
    victim.y = heldY - sin(Math.PI * flight) * heightPx + 40 * flight * flight * flight;
  }

  /** Eases both fighters to arm's length, moving the attacker if the victim is against a wall. */
  private pullIntoHold(grapple: ActiveGrapple, dtMs: number): void {
    const { attacker, victim, dir } = grapple;
    const ease = 1 - expDecay(dtMs / 35);
    const wantedX = victim.x + (attacker.x + dir * HOLD.gapPx - victim.x) * ease;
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
    } else if (grapple.move === 'ground_pound' || grapple.move === 'down_punch') {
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
