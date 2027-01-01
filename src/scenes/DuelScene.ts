import type { PlaceBox } from '../input/InputController';
import type { ArenaMatch } from '../sim/ArenaMatch';
import type { Fighter } from '../sim/Fighter';
import { STEP_SEC } from '../sim/FixedStepper';
import { FightScene } from './FightScene';

/** What Arena and online matches share: one rival, and rounds with banners and a K.O. */
export abstract class DuelScene extends FightScene {
  public match!: ArenaMatch;
  /** The rival, whichever side they start on. */
  public p2!: Fighter;

  /** Called when the K.O. has played out and the match waits for someone to go on. */
  protected abstract onRoundOver(): void;

  /** Whether a finished match goes on the player's record. */
  protected get isFightCounted(): boolean {
    return true;
  }

  /** Runs one step of the match with `step`, then shows what it changed. */
  protected showStep(step: () => void): void {
    const { match } = this;
    const phaseBefore = match.phase;
    const wasFrozen = match.sim.isFrozen;
    step();

    if (match.phase === 'fight' && !wasFrozen && phaseBefore === 'fight') {
      this.bannerTimerSec -= STEP_SEC;
      if (this.bannerTimerSec <= 0) {
        this.bannerText = '';
      }
    }
    this.showCountdown();
    this.showEvents();
    if (match.phase !== phaseBefore) {
      if (match.phase === 'ko') {
        this.showKo();
      } else if (match.phase === 'fight') {
        this.showRoundBanner();
      } else if (match.phase === 'countdown') {
        this.onRoundStart();
      } else if (match.phase === 'between_rounds') {
        this.onRoundOver();
      }
    }
  }

  protected get isFightOn(): boolean {
    return this.match.phase === 'fight';
  }

  protected get shownOpponent(): Fighter {
    return this.p2;
  }

  protected get roundText(): string {
    const { roundNumber } = this.match;
    const label = this.getRoundLabel(roundNumber);
    const p1Wins = this.match.roundsWon(this.p1.team);
    const p2Wins = this.match.roundsWon(this.p2.team);
    if (p1Wins === 0 && p2Wins === 0 && roundNumber === 1) {
      return label;
    }
    return `${label} (${p1Wins}-${p2Wins})`;
  }

  protected get place(): readonly PlaceBox[] {
    return [{ label: 'Round', value: this.match.roundNumber }];
  }

  private getRoundLabel(roundNum: number): string {
    if (roundNum === 1) {
      return 'Round 1';
    }
    if (roundNum === 2) {
      return 'Round 2';
    }
    return 'Final Round';
  }

  /** Clears the page once a round has been set up. */
  protected onRoundStart(): void {
    this.clearEffects();
    this.obstacles.reset();
    this.pickups.clear();
    this.showRoundBanner();
    this.showCountdown();
  }

  private showRoundBanner(): void {
    this.bannerTimerSec = 0.65;
    this.bannerText = `${this.getRoundLabel(this.match.roundNumber).toUpperCase()} — FIGHT!`;
  }

  private showCountdown(): void {
    const { countdown, roundNumber } = this.match;
    if (countdown !== null) {
      this.bannerText = `${this.getRoundLabel(roundNumber).toUpperCase()} IN ${countdown}`;
    }
  }

  protected getMatchOverText(hasWon: boolean): string {
    return hasWon ? 'K.O.! — YOU WIN THE MATCH!' : 'K.O.! — RIVAL WINS MATCH!';
  }

  protected showKo(): void {
    this.bannerTimerSec = 0;
    this.cameraController.addShake(10.5);

    const winningTeam = this.match.lastWinner;
    if (winningTeam === null) {
      const midX = (this.p1.x + this.p2.x) * 0.5;
      const midY = Math.min(this.p1.y, this.p2.y) - 95;
      this.spawnImpactBurst(midX, midY, 54, 10, 0x1f2937, 0xb91c1c, false);
      this.spawnCallout(midX, midY - 20, 'DOUBLE K.O.!', '#1f2937', true);
      this.bannerText = 'DOUBLE K.O.!';
      return;
    }

    const playerWon = winningTeam === this.p1.team;
    const loser = playerWon ? this.p2 : this.p1;
    const { accentColor, inkColor } = this.appearanceOf(playerWon ? this.p1 : this.p2);
    this.spawnImpactBurst(loser.x, loser.y - 78, 56, 11, accentColor, inkColor, false);
    this.spawnCallout(
      loser.x,
      loser.y - 115,
      'K.O.!',
      playerWon ? this.hexToCss(accentColor) : '#b91c1c',
      true,
    );
    const isMatchOver = this.match.isOver;
    if (isMatchOver && this.isFightCounted) {
      this.profile.recordFight(this.p1.style, playerWon);
    }
    this.bannerText = isMatchOver ? this.getMatchOverText(playerWon) : 'K.O.!';
  }
}
