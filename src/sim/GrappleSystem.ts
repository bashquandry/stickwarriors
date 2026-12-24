import { GRAPPLE, GRAPPLE_MOVES } from '../data/gameDesign';
import type { GrappleMove } from '../types';
import type { Fighter } from './Fighter';

export interface GrappleHooks {
  /** Limits a sideways move at walls, crates and the edge of the stage. */
  clampX: (fromX: number, toX: number, feetY: number) => number;
  /** Called at the instant the headbutt, knee or slam lands. */
  onStrike: (attacker: Fighter, victim: Fighter, move: GrappleMove) => void;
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
 * counted, so one, two and three taps can each lead to a different move. Separate pairs can
 * grapple at the same time.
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

    this.waiting.delete(attacker);
    this.waiting.delete(victim);
    const dir = victim.x >= attacker.x ? 1 : -1;
    attacker.enterGrapple('grapple', dir);
    victim.enterGrapple('grabbed', dir === 1 ? -1 : 1);
    this.active.push({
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
    });
  }

  private advance(grapple: ActiveGrapple, dtMs: number): void {
    const { attacker, victim } = grapple;
    if (attacker.action !== 'grapple' || (!grapple.struck && victim.action !== 'grabbed')) {
      this.cancel(grapple);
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
      this.end(grapple);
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
