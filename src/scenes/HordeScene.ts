import type Phaser from 'phaser';
import { ENEMY_RANKS, type EnemyRankId } from '../data/gameDesign';
import { SketchGraphics } from '../rendering/SketchGraphics';
import type { Fighter } from '../sim/Fighter';
import { STEP_SEC } from '../sim/FixedStepper';
import { DOWN_SEC, HordeMatch, type HordeEvent } from '../sim/HordeMatch';
import type { AvatarAppearance, InputState } from '../types';
import { FightScene } from './FightScene';

const RANK_LOOKS: Record<EnemyRankId, AvatarAppearance> = {
  grunt: {
    inkColor: 0x52525b,
    accentColor: 0x71717a,
    headSolid: false,
    headAccessory: 'none',
    hasArmor: false,
  },
  minion: {
    inkColor: 0x7c2d12,
    accentColor: 0xc2410c,
    headSolid: false,
    headAccessory: 'cap',
    hasArmor: false,
  },
  warrior: {
    inkColor: 0x7f1d1d,
    accentColor: 0xdc2626,
    headSolid: true,
    headAccessory: 'headband',
    hasArmor: false,
  },
  elite: {
    inkColor: 0x3b0764,
    accentColor: 0x9333ea,
    headSolid: true,
    headAccessory: 'helmet',
    hasArmor: true,
  },
};

const FADE_IN_SEC = 0.35;
const FADE_OUT_SEC = 0.5;
const HEALTH_LINE_WIDTH = 46;
const HEALTH_LINE_ABOVE_FEET = 164;

/** Horde: waves of ranked enemies until the player falls. */
export class HordeScene extends FightScene {
  public match!: HordeMatch;
  private healthLines!: Phaser.GameObjects.Graphics;
  private readonly arrivedAtMs = new Map<Fighter, number>();

  public constructor() {
    super('horde');
  }

  protected startMode(): void {
    this.views.get(this.p1)?.setDepth(21);
    this.healthLines = this.add.graphics();
    this.healthLines.setDepth(22);
    this.match = new HordeMatch(this.sim, this.p1);
    this.applyProfile();
    this.startWave();
  }

  protected stepFight(playerInput: InputState): void {
    const { match } = this;
    const phaseBefore = match.phase;
    match.step(playerInput);

    this.bannerTimerSec -= STEP_SEC;
    if (this.bannerTimerSec <= 0) {
      this.bannerText = '';
    }
    this.showEvents();
    for (const event of match.takeEvents()) {
      this.showHordeEvent(event);
    }
    if (match.phase !== phaseBefore) {
      this.onPhaseChange();
    }
  }

  private onPhaseChange(): void {
    const { match } = this;
    switch (match.phase) {
      case 'intro':
        this.startWave();
        break;
      case 'fight':
        break;
      case 'cleared':
        this.saveXp();
        this.showBanner(`WAVE ${match.wave} CLEARED!`, 1.5);
        break;
      case 'break':
        this.obstacles.reset();
        this.spendCombatPoints(() => {
          if (match.phase === 'break') {
            this.applyProfile();
            match.startNextWave();
            this.startWave();
          }
        });
        break;
      case 'ko':
        this.saveXp();
        this.cameraController.addShake(10.5);
        this.spawnImpactBurst(this.p1.x, this.p1.y - 78, 56, 11, 0xdc2626, 0x7f1d1d, false);
        this.showBanner('K.O.!', 1.6);
        break;
      case 'over':
        this.inputController.showHordeResult({
          wave: match.wave,
          wavesCleared: match.wavesCleared,
          knockouts: match.knockouts,
        });
        break;
    }
  }

  private showHordeEvent(event: HordeEvent): void {
    const { fighter, rank } = event.enemy;
    switch (event.type) {
      case 'arrived':
        this.addView(fighter, RANK_LOOKS[rank]).setAlpha(0);
        this.arrivedAtMs.set(fighter, this.sim.timeMs);
        if (rank === 'elite') {
          this.showBanner('ELITE!', 1);
        }
        break;
      case 'knocked_out': {
        this.profile.recordKnockout();
        const { inkColor, accentColor } = this.views.get(this.p1)!.getAppearance();
        this.cameraController.addShake(6);
        this.spawnImpactBurst(fighter.x, fighter.y - 78, 44, 10, accentColor, inkColor, false);
        this.spawnCallout(fighter.x, fighter.y - 115, 'K.O.!', this.hexToCss(accentColor), true);
        break;
      }
      case 'left':
        this.removeView(fighter);
        this.arrivedAtMs.delete(fighter);
        break;
    }
  }

  private showBanner(text: string, seconds: number): void {
    this.bannerText = text;
    this.bannerTimerSec = seconds;
  }

  private startWave(): void {
    this.profile.recordWave(this.match.wave);
    this.showBanner(`WAVE ${this.match.wave}`, 1.1);
  }

  protected drawFight(dtSec: number, isPaused: boolean): void {
    super.drawFight(dtSec, isPaused);
    this.healthLines.clear();
    for (const { fighter, downSec } of this.match.enemies) {
      const view = this.views.get(fighter);
      if (!view) {
        continue;
      }
      const ageSec = (this.sim.timeMs - (this.arrivedAtMs.get(fighter) ?? 0)) / 1000;
      const alpha =
        downSec === null
          ? Math.min(1, ageSec / FADE_IN_SEC)
          : Math.min(1, Math.max(0, DOWN_SEC - downSec) / FADE_OUT_SEC);
      view.setAlpha(alpha);
      if (downSec === null) {
        const { accentColor } = view.getAppearance();
        this.drawHealthLine(view.x, view.y, fighter.hp / fighter.maxHp, accentColor, alpha);
      }
    }
    this.inputController.setWave(this.match.wave, this.match.enemiesLeft);
  }

  /** A pen stroke over an enemy's head that gets shorter as it's hurt. */
  private drawHealthLine(x: number, feetY: number, health: number, color: number, alpha: number): void {
    const left = x - HEALTH_LINE_WIDTH / 2;
    const y = feetY - HEALTH_LINE_ABOVE_FEET;
    const g = this.healthLines;
    SketchGraphics.sketchLine(g, left, y, left + HEALTH_LINE_WIDTH, y, 0x57534e, 1.2, 5, alpha * 0.45);
    if (health > 0) {
      SketchGraphics.sketchLine(g, left, y, left + HEALTH_LINE_WIDTH * health, y, color, 4, 9, alpha);
    }
  }

  /** Follows the player and the enemies still standing, and lets go of ones knocked out. */
  protected get cameraSubjects(): readonly { readonly x: number; readonly y: number }[] {
    return [...this.views.values()].filter(
      ({ fighter }) => fighter === this.p1 || fighter.hp > 0,
    );
  }

  protected restart(): void {
    this.p1.addCombatPoints(-this.p1.combatPoints);
    this.clearEffects();
    this.pickups.clear();
    this.match.restart();
    this.obstacles.reset();
    for (const event of this.match.takeEvents()) {
      this.showHordeEvent(event);
    }
    this.applyProfile();
    this.startWave();
    this.snapCamera();
    this.pushHudSnapshot();
  }

  protected cleanup(): void {
    super.cleanup();
    this.arrivedAtMs.clear();
  }

  protected get isFightOn(): boolean {
    return this.match.phase === 'fight';
  }

  protected get shownOpponent(): Fighter | null {
    const nearest = this.sim.nearestOpponent(this.p1);
    return nearest && nearest.hp > 0 ? nearest : null;
  }

  protected rankOf(fighter: Fighter): string {
    const enemy = this.match.enemies.find((other) => other.fighter === fighter);
    return enemy ? ENEMY_RANKS[enemy.rank].label : super.rankOf(fighter);
  }

  protected get roundText(): string {
    return `Horde: Wave ${this.match.wave}`;
  }
}
