import { SparringAI, type SparringMode } from '../ai/SparringAI';
import { FREE_RIVAL } from '../data/career';
import { STYLE_IDS, STYLES } from '../data/styles';
import { ArenaMatch } from '../sim/ArenaMatch';
import { STEP_SEC } from '../sim/FixedStepper';
import type { AvatarAppearance, FightingStyle, GameMode, InputState } from '../types';
import { DuelScene } from './DuelScene';

export const RIVAL_TEAM = 2;

export function rivalAppearance(roundNumber: number): AvatarAppearance {
  // Rival visual progression on Round 2+ (armored torso + hand shapes + helmet)
  return {
    inkColor: 0x7f1d1d,
    accentColor: 0xdc2626,
    headSolid: roundNumber >= 3,
    headAccessory: roundNumber >= 2 ? 'helmet' : 'cap',
    hasArmor: roundNumber >= 2,
  };
}

/** Free 1v1: one rival as strong as the player, best of three rounds. Nothing is earned. */
export class ArenaScene extends DuelScene {
  public sparringAi!: SparringAI;
  /** Whether the rival has held back at any point in this match. */
  private isPractice = false;

  public constructor(mode: GameMode = 'arena') {
    super(mode);
  }

  protected pickRivalStyle(): FightingStyle {
    return STYLE_IDS[Math.floor(Math.random() * STYLE_IDS.length)];
  }

  protected startMode(): void {
    this.p2 = this.sim.addFighter({
      id: 'p2',
      name: 'RIVAL',
      team: RIVAL_TEAM,
      startX: 180,
      facing: -1,
      style: this.pickRivalStyle(),
    });
    this.addView(this.p2, rivalAppearance(1));
    this.sparringAi = new SparringAI('ai_brawler');
    this.inputController.setSparringMode('ai_brawler');
    this.match = new ArenaMatch(this.sim, [
      { fighter: this.p1, x: -180, facing: 1 },
      { fighter: this.p2, x: 180, facing: -1 },
    ]);
    this.onRoundStart();
    this.introduceRival();
  }

  protected introduceRival(): void {
    this.inputController.showToast(`Your rival fights ${STYLES[this.p2.style].label}`);
  }

  protected stepFight(playerInput: InputState): void {
    const { match } = this;
    const inputs = new Map<string, InputState>([[this.p1.id, playerInput]]);
    if (match.acceptsInput) {
      inputs.set(this.p2.id, this.sparringAi.computeInput(STEP_SEC, this.p2, this.p1));
    }
    this.showStep(() => match.step(inputs));
  }

  protected onRoundOver(): void {
    this.match.startNextRound();
    this.onRoundStart();
    this.pushHudSnapshot();
  }

  protected restart(): void {
    // Reset session-only Combat Points while preserving the saved profile & stored specials
    this.p1.addCombatPoints(-this.p1.combatPoints);
    this.p2.addCombatPoints(-this.p2.combatPoints);
    this.p2.storedSpecials = 0;
    this.p1.storedSpecials = this.profile.storedSpecials;

    this.p2.style = this.pickRivalStyle();

    this.match.restart();
    this.onRoundStart();
    this.introduceRival();
    this.snapCamera();
    this.pushHudSnapshot();
  }

  protected changeSparringMode(mode: SparringMode): void {
    this.sparringAi.setMode(mode);
    this.inputController.setSparringMode(mode);
    this.isPractice ||= mode !== 'ai_brawler';
  }

  /** Beating an opponent that was told not to fight back isn't a win. */
  protected get isFightCounted(): boolean {
    return !this.isPractice;
  }

  /** Applies the player's saved build and the rival's look once a round has been set up. */
  protected onRoundStart(): void {
    super.onRoundStart();
    if (this.match.roundNumber === 1) {
      this.isPractice = this.sparringAi.getMode() !== 'ai_brawler';
    }
    this.applyProfile();
    const rival = this.profile.career.buildOpponent(FREE_RIVAL, this.p2.style, this.p1.style);
    this.p2.applySkillStats(rival.stats);
    this.p2.locked = rival.locked;
    this.learned.set(this.p2, rival.learned);
    this.views.get(this.p2)?.setAppearance(rivalAppearance(this.match.roundNumber));
  }
}
