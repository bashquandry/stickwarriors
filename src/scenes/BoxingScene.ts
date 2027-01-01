import { FightSim } from '../sim/FightSim';
import type { FightingStyle } from '../types';
import { BoxingRing, RING_HALF_WIDTH } from '../world/BoxingRing';
import { ArenaScene } from './ArenaScene';

/** Boxing: Arena's rounds in a roped ring, where both fighters can only punch. */
export class BoxingScene extends ArenaScene {
  public constructor() {
    super('boxing');
  }

  protected createSim(): FightSim {
    new BoxingRing(this, this.stageConfig.groundY);
    return new FightSim(
      { ...this.stageConfig, worldLeft: -RING_HALF_WIDTH, worldRight: RING_HALF_WIDTH },
      { isBare: true },
    );
  }

  protected get playerStyle(): FightingStyle {
    return 'boxing';
  }

  protected pickRivalStyle(): FightingStyle {
    return 'boxing';
  }

  protected introduceRival(): void {
    this.inputController.showToast('Left: quick hand. Right: power hand. Up, or block and back: slip.');
  }
}
