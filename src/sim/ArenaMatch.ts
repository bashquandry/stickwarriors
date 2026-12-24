import type { InputState } from '../types';
import type { FightSim } from './FightSim';
import type { Fighter } from './Fighter';
import { STEP_SEC } from './FixedStepper';

/** 'between_rounds' lasts until startNextRound() is called. */
export type RoundPhase = 'intro' | 'fight' | 'ko' | 'between_rounds';

export interface StartPosition {
  fighter: Fighter;
  x: number;
  facing: 1 | -1;
}

const INTRO_SEC = 0.6;
const KO_SEC = 2.0;
const KO_FREEZE_SEC = 0.085;
const ROUNDS_TO_WIN = 2;
const FINAL_ROUND = 3;

/** Arena rounds: a short intro, a fight until one team is left, and best of three. */
export class ArenaMatch {
  public readonly sim: FightSim;
  public phase: RoundPhase = 'intro';
  public roundNumber = 1;
  /** The team that won the latest round, or null after a draw. */
  public lastWinner: number | null = null;

  private readonly positions: readonly StartPosition[];
  private readonly wins = new Map<number, number>();
  private phaseTimerSec = 0;

  public constructor(sim: FightSim, positions: readonly StartPosition[]) {
    this.sim = sim;
    this.positions = positions;
    this.startRound();
  }

  public roundsWon(team: number): number {
    return this.wins.get(team) ?? 0;
  }

  public hasWonMatch(team: number): boolean {
    return this.roundsWon(team) >= ROUNDS_TO_WIN;
  }

  /** Whether the next step will act on input. AI players only need to think when it will. */
  public get acceptsInput(): boolean {
    return (
      !this.sim.isFrozen &&
      (this.phase === 'fight' || (this.phase === 'intro' && this.phaseTimerSec <= STEP_SEC))
    );
  }

  public step(inputs: ReadonlyMap<string, InputState>): void {
    if (!this.sim.isFrozen) {
      this.advanceTimer();
    }
    const isLive = this.phase === 'fight';
    this.sim.step(inputs, isLive);
    if (isLive) {
      this.checkForKo();
    }
  }

  /** Starts the next round, or a new match if someone has won this one. */
  public startNextRound(): void {
    if ([...this.wins.keys()].some((team) => this.hasWonMatch(team))) {
      this.wins.clear();
      this.roundNumber = 1;
    } else {
      this.roundNumber = Math.min(FINAL_ROUND, this.roundNumber + 1);
    }
    this.startRound();
  }

  public restart(): void {
    this.wins.clear();
    this.roundNumber = 1;
    this.startRound();
  }

  private startRound(): void {
    this.sim.resetStage();
    for (const { fighter, x, facing } of this.positions) {
      fighter.reset(x, facing);
    }
    this.phase = 'intro';
    this.phaseTimerSec = INTRO_SEC;
  }

  private advanceTimer(): void {
    if (this.phase !== 'intro' && this.phase !== 'ko') {
      return;
    }
    this.phaseTimerSec -= STEP_SEC;
    if (this.phaseTimerSec <= 0) {
      this.phase = this.phase === 'intro' ? 'fight' : 'between_rounds';
    }
  }

  private checkForKo(): void {
    const standing = this.sim.fighters.filter((fighter) => fighter.hp > 0);
    const teams = new Set(standing.map((fighter) => fighter.team));
    if (teams.size > 1) {
      return;
    }
    this.lastWinner = standing[0]?.team ?? null;
    if (this.lastWinner !== null) {
      this.wins.set(this.lastWinner, this.roundsWon(this.lastWinner) + 1);
    }
    this.sim.cancelGrapples();
    for (const fighter of standing) {
      fighter.setVictory();
    }
    this.sim.freeze(KO_FREEZE_SEC);
    this.phase = 'ko';
    this.phaseTimerSec = KO_SEC;
  }
}
