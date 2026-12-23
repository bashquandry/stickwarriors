import { GRAPPLE, GRAPPLE_MOVES } from '../data/gameDesign';
import type { StickFighter } from '../entities/StickFighter';
import type { GrappleMove } from '../types';

export interface GrappleHooks {
  /** Limits a sideways move at walls, crates and the edge of the stage. */
  clampX: (fromX: number, toX: number, feetY: number) => number;
  /** Called at the instant the headbutt, knee or slam lands. */
  onStrike: (attacker: StickFighter, victim: StickFighter, move: GrappleMove) => void;
}

interface ActiveGrapple {
  attacker: StickFighter;
  victim: StickFighter;
  dir: 1 | -1;
  taps: number;
  sinceTapMs: number;
  move: GrappleMove | null;
  moveMs: number;
  struck: boolean;
  throwFromX: number;
  throwToX: number;
  floorY: number;
}

/** Picks the strongest move earned by a number of taps. */
function moveForTaps(taps: number): GrappleMove {
  const moves = Object.keys(GRAPPLE_MOVES) as GrappleMove[];
  return moves.reduce((best, move) =>
    GRAPPLE_MOVES[move].taps <= taps && GRAPPLE_MOVES[move].taps > GRAPPLE_MOVES[best].taps
      ? move
      : best,
  );
}

const MOST_TAPS = Math.max(...Object.values(GRAPPLE_MOVES).map((spec) => spec.taps));

/**
 * Runs close-range grapples. The first tap grabs at once, and the hold lasts while taps are
 * counted, so one, two and three taps can each lead to a different move.
 */
export class GrappleSystem {
  private readonly hooks: GrappleHooks;
  private active: ActiveGrapple | null = null;
  private readonly waiting = new Map<StickFighter, { taps: number; ms: number }>();

  public constructor(hooks: GrappleHooks) {
    this.hooks = hooks;
  }

  public isActive(): boolean {
    return this.active !== null;
  }

  public canGrab(attacker: StickFighter, victim: StickFighter): boolean {
    return (
      this.active === null &&
      attacker.canStartGrapple() &&
      victim.canBeGrabbed() &&
      Math.abs(attacker.x - victim.x) <= GRAPPLE.rangePx &&
      Math.abs(attacker.y - victim.y) <= 8
    );
  }

  public update(dtMs: number, first: StickFighter, second: StickFighter): void {
    this.collectTaps(dtMs, first, second);
    this.collectTaps(dtMs, second, first);
    if (this.active) {
      this.advance(this.active, dtMs);
    }
  }

  public cancel(): void {
    this.active?.attacker.leaveGrapple();
    this.active?.victim.leaveGrapple();
    this.active = null;
    this.waiting.clear();
  }

  private collectTaps(dtMs: number, attacker: StickFighter, victim: StickFighter): void {
    const taps = attacker.takeGrappleTaps();
    if (this.active) {
      if (taps > 0 && this.active.attacker === attacker && this.active.move === null) {
        this.active.taps += taps;
        this.active.sinceTapMs = 0;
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
    if (!this.canGrab(attacker, victim)) {
      this.waiting.set(attacker, { taps: total, ms });
      return;
    }

    this.waiting.clear();
    const dir = victim.x >= attacker.x ? 1 : -1;
    attacker.enterGrapple('grapple', dir);
    victim.enterGrapple('grabbed', dir === 1 ? -1 : 1);
    this.active = {
      attacker,
      victim,
      dir,
      taps: total,
      sinceTapMs: 0,
      move: null,
      moveMs: 0,
      struck: false,
      throwFromX: victim.x,
      throwToX: victim.x,
      floorY: victim.y,
    };
  }

  private advance(grapple: ActiveGrapple, dtMs: number): void {
    const { attacker, victim } = grapple;
    if (attacker.action !== 'grapple' || (!grapple.struck && victim.action !== 'grabbed')) {
      victim.y = grapple.struck ? victim.y : grapple.floorY;
      this.cancel();
      return;
    }

    if (grapple.move === null) {
      this.pullIntoHold(grapple, dtMs);
      grapple.sinceTapMs += dtMs;
      if (grapple.taps < MOST_TAPS && grapple.sinceTapMs < GRAPPLE.tapWindowMs) {
        return;
      }
      grapple.move = moveForTaps(grapple.taps);
      if (grapple.move === 'flip') {
        this.aimThrow(grapple);
      }
    }

    const move = grapple.move;
    const spec = GRAPPLE_MOVES[move];
    grapple.moveMs += dtMs;
    const windup = Math.min(1, grapple.moveMs / spec.strikeAtMs);
    const recovery = Math.min(
      1,
      Math.max(0, grapple.moveMs - spec.strikeAtMs) / (spec.durationMs - spec.strikeAtMs),
    );
    attacker.setGrapplePose(move, windup, recovery);

    if (!grapple.struck) {
      victim.setGrapplePose(move, windup, 0);
      if (move === 'flip') {
        // Up and over in an arc, ending lower than standing because the body lands flat
        victim.x = grapple.throwFromX + (grapple.throwToX - grapple.throwFromX) * windup;
        victim.y =
          grapple.floorY - Math.sin(Math.PI * windup) * GRAPPLE.throwHeightPx + 40 * windup ** 3;
      }
      if (windup >= 1) {
        grapple.struck = true;
        victim.y = grapple.floorY;
        victim.preventGrabs(GRAPPLE.regrabDelayMs);
        this.hooks.onStrike(attacker, victim, move);
      }
    }

    if (grapple.moveMs >= spec.durationMs) {
      attacker.leaveGrapple();
      this.active = null;
    }
  }

  /** Eases both fighters to arm's length, moving the attacker if the victim is against a wall. */
  private pullIntoHold(grapple: ActiveGrapple, dtMs: number): void {
    const { attacker, victim, dir } = grapple;
    const ease = 1 - Math.exp(-dtMs / 35);
    const wantedX = victim.x + (attacker.x + dir * GRAPPLE.holdGapPx - victim.x) * ease;
    victim.x = this.hooks.clampX(victim.x, wantedX, victim.y);
    const shortfall = wantedX - victim.x;
    if (Math.abs(shortfall) > 0.5) {
      attacker.x = this.hooks.clampX(attacker.x, attacker.x - shortfall, attacker.y);
    }
  }

  /** Throws behind the attacker, or back in front when there's no room behind. */
  private aimThrow(grapple: ActiveGrapple): void {
    const { attacker, victim, dir } = grapple;
    const behind = this.hooks.clampX(
      attacker.x,
      attacker.x - dir * GRAPPLE.throwDistancePx,
      attacker.y,
    );
    const hasRoom = Math.abs(behind - attacker.x) >= GRAPPLE.throwDistancePx * 0.7;
    grapple.throwFromX = victim.x;
    grapple.throwToX = hasRoom
      ? behind
      : this.hooks.clampX(victim.x, attacker.x + dir * GRAPPLE.throwDistancePx, victim.y);
  }
}
