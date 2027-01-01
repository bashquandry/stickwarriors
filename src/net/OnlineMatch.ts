import { ArenaMatch } from '../sim/ArenaMatch';
import type { Fighter } from '../sim/Fighter';
import { FightSim } from '../sim/FightSim';
import { seededRandom } from '../sim/random';
import type { FightingStyle, InputState, StageConfig } from '../types';

const START_X = 180;
const IDS = ['left', 'right'] as const;

export interface OnlineMatchOptions {
  seed: number;
  /** Fighting styles by side. */
  styles: readonly [FightingStyle, FightingStyle];
}

/**
 * A best of three between two players, built the same way on both devices. Everything that changes
 * the fight happens inside step(), so both devices only have to agree on the controls.
 */
export class OnlineMatch {
  public readonly sim: FightSim;
  public readonly match: ArenaMatch;
  /** Fighters by side. */
  public readonly fighters: readonly [Fighter, Fighter];
  private stepCount = 0;

  public constructor(stage: StageConfig, { seed, styles }: OnlineMatchOptions) {
    this.sim = new FightSim(stage, { random: seededRandom(seed) });
    // Skills and stored Specials stay out of it, so the better player wins, not the older save
    const join = (side: 0 | 1): Fighter =>
      this.sim.addFighter({
        id: IDS[side],
        name: `PLAYER ${side + 1}`,
        team: side + 1,
        startX: side === 0 ? -START_X : START_X,
        facing: side === 0 ? 1 : -1,
        style: styles[side],
        canPerfectBlock: true,
      });
    this.fighters = [join(0), join(1)];
    this.match = new ArenaMatch(
      this.sim,
      [
        { fighter: this.fighters[0], x: -START_X, facing: 1 },
        { fighter: this.fighters[1], x: START_X, facing: -1 },
      ],
      { opening: 'countdown' },
    );
  }

  public get steps(): number {
    return this.stepCount;
  }

  /** True once someone has won the match and their K.O. has played out. */
  public get isOver(): boolean {
    return (
      this.match.phase === 'between_rounds' &&
      this.fighters.some(({ team }) => this.match.hasWonMatch(team))
    );
  }

  /** @param inputs Both players' controls by side. */
  public step(inputs: readonly [InputState, InputState]): void {
    if (this.isOver) {
      return;
    }
    this.stepCount += 1;
    this.match.step(
      new Map([
        [IDS[0], inputs[0]],
        [IDS[1], inputs[1]],
      ]),
    );
    if (this.match.phase === 'between_rounds' && !this.isOver) {
      this.match.startNextRound();
    }
  }

  /** A number that differs as soon as two copies of the fight do. */
  public checksum(): number {
    const state = [this.match.roundNumber, this.sim.obstacles.crateHp, this.sim.pickups.active.length];
    for (const f of this.fighters) {
      state.push(f.x, f.y, f.vx, f.vy, f.facing, f.hp, f.stamina, f.combatPoints, f.stunMeter, f.guard);
      state.push(f.stateTimerMs, f.comboCount, f.storedSpecials, f.hobbles.limpMs);
    }
    let hash = 0x811c9dc5;
    for (const byte of new Uint8Array(new Float64Array(state).buffer)) {
      hash = Math.imul(hash ^ byte, 0x01000193);
    }
    return hash >>> 0;
  }
}
