import type { FightingStyle } from '../types';
import { TrainingScene } from './TrainingScene';

/** Boxing: rounds in a roped ring, where both fighters can only punch. */
export class BoxingScene extends TrainingScene {
  public constructor() {
    super('boxing');
  }

  protected get playerStyle(): FightingStyle {
    return 'boxing';
  }
}
