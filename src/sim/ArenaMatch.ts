import type { InputState } from '../types';
import type { FightSim } from './FightSim';
import type { Fighter } from './Fighter';
import { STEP_SEC } from './FixedStepper';

/**
 * A match opens with a short 'intro'. 'between_rounds' lasts until startNextRound() is called,
 * which begins the 'countdown' to the next round.
 */
export type RoundPhase = 'intro' | 'countdown' | 'fight' | 'ko' | 'between_rounds';

export interface StartPosition {
  fighter: Fighter;
  x: number;
  facing: 1 | -1;
}

const INTRO_SEC = 0.6;
const COUNTDOWN_SEC = 3;
const KO_SEC = 2.0;
const KO_FREEZE_SEC = 0.085;
const ROUNDS_TO_WIN = 2;
const FINAL_ROUND = 3;

export interface ArenaMatchOptions {
  /** How a match starts: a short 'intro', or a full 'countdown' like later rounds. */
  opening?: 'intro' | 'countdown';
  /** Fights all three rounds, whoever wins them, as training does. */
  playsEveryRound?: boolean;
}

/** Arena rounds: a fight until one team is left, a countdown between rounds, and best of three. */
export class ArenaMatch {
  public readonly sim: FightSim;
  public phase: RoundPhase = 'intro';
  public roundNumber = 1;
  /** The team that won the latest round, or null after a draw. */
  public lastWinner: number | null = null;

  private readonly positions: readonly StartPosition[];
  private readonly opening: 'intro' | 'countdown';
  private readonly playsEveryRound: boolean;
  private readonly wins = new Map<number, number>();
  private phaseTimerSec = 0;

  public constructor(
    sim: FightSim,
    positions: readonly StartPosition[],
    { opening = 'intro', playsEveryRound = false }: ArenaMatchOptions = {},
  ) {
    this.sim = sim;
    this.positions = positions;
    this.opening = opening;
    this.playsEveryRound = playsEveryRound;
    this.startRound(opening);
  }

  public roundsWon(team: number): number {
    return this.wins.get(team) ?? 0;
  }

  public hasWonMatch(team: number): boolean {
    return this.roundsWon(team) >= ROUNDS_TO_WIN;
  }

  /** True once the match has been decided, from the K.O. that did it. */
  public get isOver(): boolean {
    const isRoundOver = this.phase === 'ko' || this.phase === 'between_rounds';
    return this.playsEveryRound
      ? isRoundOver && this.roundNumber >= FINAL_ROUND
      : [...this.wins.keys()].some((team) => this.hasWonMatch(team));
  }

  /** Whether the next step will act on input. AI players only need to think when it will. */
  public get acceptsInput(): boolean {
    return (
      !this.sim.isFrozen &&
      (this.phase === 'fight' || (this.isStarting && this.phaseTimerSec <= STEP_SEC))
    );
  }

  /** The number to show while counting down to a round, or null at any other time. */
  public get countdown(): number | null {
    return this.phase === 'countdown' ? Math.ceil(this.phaseTimerSec) : null;
  }

  private get isStarting(): boolean {
    return this.phase === 'intro' || this.phase === 'countdown';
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

  /** Counts down to the next round, or to a new match if someone has won this one. */
  public startNextRound(): void {
    if (this.isOver) {
      this.wins.clear();
      this.roundNumber = 1;
    } else {
      this.roundNumber = Math.min(FINAL_ROUND, this.roundNumber + 1);
    }
    this.startRound('countdown');
  }

  public restart(): void {
    this.wins.clear();
    this.roundNumber = 1;
    this.startRound(this.opening);
  }

  private startRound(phase: 'intro' | 'countdown'): void {
    this.sim.resetStage();
    for (const { fighter, x, facing } of this.positions) {
      fighter.reset(x, facing);
    }
    this.phase = phase;
    this.phaseTimerSec = phase === 'intro' ? INTRO_SEC : COUNTDOWN_SEC;
  }

  private advanceTimer(): void {
    if (!this.isStarting && this.phase !== 'ko') {
      return;
    }
    this.phaseTimerSec -= STEP_SEC;
    if (this.phaseTimerSec <= 0) {
      this.phase = this.phase === 'ko' ? 'between_rounds' : 'fight';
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
