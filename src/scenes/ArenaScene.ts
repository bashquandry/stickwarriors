import type { AvatarAppearance, InputState } from '../types';
import { SparringAI, type SparringMode } from '../ai/SparringAI';
import { ArenaMatch } from '../sim/ArenaMatch';
import type { Fighter } from '../sim/Fighter';
import { STEP_SEC } from '../sim/FixedStepper';
import { FightScene, PLAYER_TEAM } from './FightScene';

const AI_MODE_SEQUENCE: ReadonlyArray<SparringMode> = ['ai_brawler', 'active_guard', 'dummy'];

const RIVAL_TEAM = 2;

function rivalAppearance(roundNumber: number): AvatarAppearance {
  // Rival visual progression on Round 2+ (armored torso + hand shapes + helmet)
  return {
    inkColor: 0x7f1d1d,
    accentColor: 0xdc2626,
    headSolid: roundNumber >= 3,
    headAccessory: roundNumber >= 2 ? 'helmet' : 'cap',
    hasArmor: roundNumber >= 2,
  };
}

/** Arena: one rival, best of three rounds, with Skill allocation between rounds. */
export class ArenaScene extends FightScene {
  public match!: ArenaMatch;
  public p2!: Fighter;
  public sparringAi!: SparringAI;

  public constructor() {
    super('arena');
  }

  protected startMode(): void {
    this.p2 = this.sim.addFighter({
      id: 'p2',
      name: 'RIVAL',
      team: RIVAL_TEAM,
      startX: 180,
      facing: -1,
      combatPath: 'fighter',
    });
    this.addView(this.p2, rivalAppearance(1));
    this.sparringAi = new SparringAI('ai_brawler');
    this.match = new ArenaMatch(this.sim, [
      { fighter: this.p1, x: -180, facing: 1 },
      { fighter: this.p2, x: 180, facing: -1 },
    ]);
    this.onRoundStart();
  }

  protected stepFight(playerInput: InputState): void {
    const { match } = this;
    const inputs = new Map<string, InputState>([[this.p1.id, playerInput]]);
    if (match.acceptsInput) {
      inputs.set(this.p2.id, this.sparringAi.computeInput(STEP_SEC, this.p2, this.p1));
    }

    const phaseBefore = match.phase;
    const wasFrozen = match.sim.isFrozen;
    match.step(inputs);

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
      } else if (match.phase === 'between_rounds') {
        this.spendCombatPoints(() => this.advanceToNextRound());
      }
    }
  }

  protected restart(): void {
    // Reset session-only Combat Points while preserving persistent profile stats, path, appearance & stored specials
    this.p1.addCombatPoints(-this.p1.combatPoints);
    this.p2.addCombatPoints(-this.p2.combatPoints);
    this.p2.storedSpecials = 0;
    this.p1.storedSpecials = this.profile.storedSpecials;

    this.match.restart();
    this.onRoundStart();
    this.snapCamera();
    this.pushHudSnapshot();
  }

  protected cycleAiMode(): void {
    const currentIdx = AI_MODE_SEQUENCE.indexOf(this.sparringAi.getMode());
    const nextMode = AI_MODE_SEQUENCE[(currentIdx + 1) % AI_MODE_SEQUENCE.length];
    this.sparringAi.setMode(nextMode);
    this.pushHudSnapshot();
  }

  protected get isFightOn(): boolean {
    return this.match.phase === 'fight';
  }

  protected get shownOpponent(): Fighter {
    return this.p2;
  }

  protected get aiModeLabel(): string {
    return this.sparringAi.getModeLabel();
  }

  protected get roundText(): string {
    const { roundNumber } = this.match;
    const label = this.getRoundLabel(roundNumber);
    const p1Wins = this.match.roundsWon(PLAYER_TEAM);
    const p2Wins = this.match.roundsWon(RIVAL_TEAM);
    if (p1Wins === 0 && p2Wins === 0 && roundNumber === 1) {
      return label;
    }
    return `${label} (${p1Wins}-${p2Wins})`;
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

  /** Applies the player's saved build and the rival's look once a round has been set up. */
  private onRoundStart(): void {
    this.clearEffects();
    this.obstacles.reset();
    this.pickups.clear();

    this.applyProfile();
    this.views.get(this.p2)?.setAppearance(rivalAppearance(this.match.roundNumber));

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

  private advanceToNextRound(): void {
    if (this.match.phase !== 'between_rounds') {
      return;
    }
    this.match.startNextRound();
    this.onRoundStart();
    this.pushHudSnapshot();
  }

  private showKo(): void {
    this.bannerTimerSec = 0;
    this.cameraController.addShake(10.5);
    this.saveXp();

    const winningTeam = this.match.lastWinner;
    if (winningTeam === null) {
      const midX = (this.p1.x + this.p2.x) * 0.5;
      const midY = Math.min(this.p1.y, this.p2.y) - 95;
      this.spawnImpactBurst(midX, midY, 54, 10, 0x1f2937, 0xb91c1c, false);
      this.spawnCallout(midX, midY - 20, 'DOUBLE K.O.!', '#1f2937', true);
      this.bannerText = 'DOUBLE K.O.!';
      return;
    }

    const playerWon = winningTeam === PLAYER_TEAM;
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
    const matchText = playerWon ? 'K.O.! — YOU WIN THE MATCH!' : 'K.O.! — RIVAL WINS MATCH!';
    this.bannerText = this.match.hasWonMatch(winningTeam) ? matchText : 'K.O.!';
  }
}
