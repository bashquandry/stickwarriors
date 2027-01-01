import { STYLES } from '../data/styles';
import { FightSim } from '../sim/FightSim';
import type { FightingStyle, GameMode, StageConfig } from '../types';
import { RING_HALF_WIDTH } from '../world/BoxingRing';
import { drawTrainingPlace } from '../world/trainingPlaces';
import { ArenaScene } from './ArenaScene';

/** A closed-in place to train, with no bench, crate or items. */
export function createTrainingSim(stage: StageConfig): FightSim {
  return new FightSim({ ...stage, worldLeft: -RING_HALF_WIDTH, worldRight: RING_HALF_WIDTH }, { isBare: true });
}

/** How a style is fought in its training. Street Fighting trains with boxing. */
export function trainingStyle(style: FightingStyle): FightingStyle {
  return style === 'street' ? 'boxing' : style;
}

/** What to try in a style's training. */
export function trainingTip(style: FightingStyle): string {
  return STYLES[style].fistsOnly
    ? 'Left: quick hand. Right: power hand. Up, or block and back: slip.'
    : 'New here: a hit, then a kick at the same height, is a big kick.';
}

/** Free training: 1v1 rounds against a partner who fights the same style, where that style is trained. */
export class TrainingScene extends ArenaScene {
  public constructor(mode: GameMode = 'training') {
    super(mode);
  }

  protected createSim(): FightSim {
    drawTrainingPlace(this, this.playerStyle, this.stageConfig.groundY);
    this.profile.career.train(this.playerStyle);
    this.profile.save();
    return createTrainingSim(this.stageConfig);
  }

  protected get playerStyle(): FightingStyle {
    return trainingStyle(super.playerStyle);
  }

  protected pickRivalStyle(): FightingStyle {
    return this.playerStyle;
  }

  protected introduceRival(): void {
    this.inputController.showToast(trainingTip(this.playerStyle));
  }

  /** The place belongs to one style, so a new pick counts from the next start. */
  protected get canChangeFighter(): boolean {
    return false;
  }

  protected restart(): void {
    this.scene.restart();
  }
}
