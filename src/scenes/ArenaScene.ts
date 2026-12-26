import { STYLE_IDS, STYLES } from '../data/styles';
import type { AvatarAppearance, FightingStyle, InputState } from '../types';
import { SparringAI, type SparringMode } from '../ai/SparringAI';
import { ArenaMatch } from '../sim/ArenaMatch';
import { STEP_SEC } from '../sim/FixedStepper';
import { DuelScene } from './DuelScene';

const AI_MODE_SEQUENCE: ReadonlyArray<SparringMode> = ['ai_brawler', 'active_guard', 'dummy'];

const RIVAL_TEAM = 2;

function pickRivalStyle(): FightingStyle {
  return STYLE_IDS[Math.floor(Math.random() * STYLE_IDS.length)];
}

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
export class ArenaScene extends DuelScene {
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
      style: pickRivalStyle(),
    });
    this.addView(this.p2, rivalAppearance(1));
    this.sparringAi = new SparringAI('ai_brawler');
    this.match = new ArenaMatch(this.sim, [
      { fighter: this.p1, x: -180, facing: 1 },
      { fighter: this.p2, x: 180, facing: -1 },
    ]);
    this.onRoundStart();
    if (this.profile.hasChosenStyle) {
      this.introduceRival();
    } else {
      this.inputController.showMainMenu();
    }
  }

  private introduceRival(): void {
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
    this.spendCombatPoints(() => this.advanceToNextRound());
  }

  protected restart(): void {
    // Reset session-only Combat Points while preserving persistent profile stats, style, appearance & stored specials
    this.p1.addCombatPoints(-this.p1.combatPoints);
    this.p2.addCombatPoints(-this.p2.combatPoints);
    this.p2.storedSpecials = 0;
    this.p1.storedSpecials = this.profile.storedSpecials;

    this.p2.style = pickRivalStyle();

    this.match.restart();
    this.onRoundStart();
    this.introduceRival();
    this.snapCamera();
    this.pushHudSnapshot();
  }

  protected cycleAiMode(): void {
    const currentIdx = AI_MODE_SEQUENCE.indexOf(this.sparringAi.getMode());
    const nextMode = AI_MODE_SEQUENCE[(currentIdx + 1) % AI_MODE_SEQUENCE.length];
    this.sparringAi.setMode(nextMode);
    this.pushHudSnapshot();
  }

  protected get aiModeLabel(): string {
    return this.sparringAi.getModeLabel();
  }

  /** Applies the player's saved build and the rival's look once a round has been set up. */
  protected onRoundStart(): void {
    super.onRoundStart();
    this.applyProfile();
    this.views.get(this.p2)?.setAppearance(rivalAppearance(this.match.roundNumber));
  }

  private advanceToNextRound(): void {
    if (this.match.phase !== 'between_rounds') {
      return;
    }
    this.match.startNextRound();
    this.onRoundStart();
    this.pushHudSnapshot();
  }

  protected showKo(): void {
    super.showKo();
    this.saveXp();
  }
}
