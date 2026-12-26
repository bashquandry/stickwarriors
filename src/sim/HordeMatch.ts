import { SparringAI } from '../ai/SparringAI';
import { BASE_MAX_HP, ENEMY_RANKS, type EnemyRankId } from '../data/gameDesign';
import { crowdLimits, enemyStats, HORDE, hordeWave, rankSkill } from '../data/hordeWaves';
import { STYLE_IDS } from '../data/styles';
import type { FightingStyle, InputState } from '../types';
import type { FightSim } from './FightSim';
import type { Fighter } from './Fighter';
import { STEP_SEC } from './FixedStepper';

/**
 * 'break' lasts until startNextWave() is called. 'ko' is the moment after the player falls, and
 * 'over' lasts until restart().
 */
export type HordePhase = 'intro' | 'fight' | 'cleared' | 'break' | 'ko' | 'over';

export interface HordeEnemy {
  readonly fighter: Fighter;
  readonly rank: EnemyRankId;
  readonly ai: SparringAI;
  /** Time since this enemy was knocked out, or null while it stands. */
  downSec: number | null;
}

export type HordeEvent =
  | { type: 'arrived'; enemy: HordeEnemy }
  | { type: 'knocked_out'; enemy: HordeEnemy }
  | { type: 'left'; enemy: HordeEnemy };

/** How long a knocked-out enemy stays on the page. */
export const DOWN_SEC = 1.3;

const INTRO_SEC = 1.2;
const CLEARED_SEC = 1.8;
const KO_SEC = 1.8;
const KO_FREEZE_SEC = 0.085;
const ENEMY_KO_FREEZE_SEC = 0.05;
const ENEMY_TEAM = 2;
const STAGE_MARGIN = 60;

/** Horde: endless waves of enemies until the player falls. */
export class HordeMatch {
  public readonly sim: FightSim;
  public readonly player: Fighter;
  public phase: HordePhase = 'intro';
  public wave = 1;
  /** Enemies knocked out since the run began. */
  public knockouts = 0;
  public readonly enemies: HordeEnemy[] = [];

  private readonly random: () => number;
  private waiting: EnemyRankId[] = [];
  private events: HordeEvent[] = [];
  private phaseTimerSec = 0;
  private spawnTimerSec = 0;
  private turnTimerSec = 0;
  private spawnCount = 0;

  public constructor(sim: FightSim, player: Fighter, random: () => number = Math.random) {
    this.sim = sim;
    this.player = player;
    this.random = random;
    this.restart();
  }

  /** Enemies left in this wave, including those still to arrive. */
  public get enemiesLeft(): number {
    return this.waiting.length + this.standing.length;
  }

  public get isPlayerActive(): boolean {
    return this.phase !== 'ko' && this.phase !== 'over';
  }

  public get wavesCleared(): number {
    return this.phase === 'cleared' || this.phase === 'break' ? this.wave : this.wave - 1;
  }

  private get standing(): HordeEnemy[] {
    return this.enemies.filter((enemy) => enemy.downSec === null);
  }

  /** Returns what happened since the last call. */
  public takeEvents(): HordeEvent[] {
    const events = this.events;
    this.events = [];
    return events;
  }

  public restart(): void {
    for (const enemy of [...this.enemies]) {
      this.remove(enemy);
    }
    this.sim.resetStage();
    this.player.reset(0, 1);
    this.knockouts = 0;
    this.startWave(1);
  }

  public startNextWave(): void {
    this.startWave(this.wave + 1);
  }

  public step(playerInput: InputState): void {
    const wasFrozen = this.sim.isFrozen;
    if (!wasFrozen) {
      this.advanceTimers();
    }

    const inputs = new Map<string, InputState>();
    if (this.isPlayerActive) {
      inputs.set(this.player.id, playerInput);
      if (!wasFrozen) {
        this.shareTurns();
        for (const { fighter, ai } of this.standing) {
          inputs.set(fighter.id, ai.computeInput(STEP_SEC, fighter, this.player));
        }
      }
    }
    this.sim.step(inputs, this.isPlayerActive);
    this.checkForKnockouts();
  }

  private startWave(wave: number): void {
    this.wave = wave;
    this.waiting = hordeWave(wave);
    this.spawnTimerSec = 0;
    this.turnTimerSec = 0;
    this.setPhase('intro', INTRO_SEC);
  }

  private setPhase(phase: HordePhase, seconds = 0): void {
    this.phase = phase;
    this.phaseTimerSec = seconds;
  }

  private advanceTimers(): void {
    for (const enemy of [...this.enemies]) {
      if (enemy.downSec !== null) {
        enemy.downSec += STEP_SEC;
        if (enemy.downSec >= DOWN_SEC) {
          this.remove(enemy);
        }
      }
    }

    this.phaseTimerSec -= STEP_SEC;
    switch (this.phase) {
      case 'intro':
        if (this.phaseTimerSec <= 0) {
          this.setPhase('fight');
        }
        break;
      case 'fight':
        this.spawnTimerSec -= STEP_SEC;
        if (
          this.spawnTimerSec <= 0 &&
          this.waiting.length > 0 &&
          this.standing.length < crowdLimits(this.wave).onPage
        ) {
          this.spawn(this.waiting.shift()!);
          this.spawnTimerSec = HORDE.spawnGapSec;
        }
        break;
      case 'cleared':
        if (this.phaseTimerSec <= 0) {
          if (this.wave % HORDE.wavesPerBreak === 0) {
            this.sim.obstacles.reset();
            this.setPhase('break');
          } else {
            this.startNextWave();
          }
        }
        break;
      case 'ko':
        if (this.phaseTimerSec <= 0) {
          this.setPhase('over');
        }
        break;
      case 'break':
      case 'over':
        break;
    }
  }

  /** Brings an enemy in from alternating sides, or from the other side when there's no room. */
  private spawn(rank: EnemyRankId): void {
    this.spawnCount += 1;
    const minX = this.sim.stage.worldLeft + STAGE_MARGIN;
    const maxX = this.sim.stage.worldRight - STAGE_MARGIN;
    let side = this.spawnCount % 2 === 1 ? 1 : -1;
    const x = this.player.x + side * HORDE.spawnDistancePx;
    if (x < minX || x > maxX) {
      side = -side;
    }

    const spec = ENEMY_RANKS[rank];
    const fighter = this.sim.addFighter({
      id: `horde-${this.spawnCount}`,
      name: spec.label.toUpperCase(),
      team: ENEMY_TEAM,
      startX: this.player.x + side * HORDE.spawnDistancePx,
      facing: side > 0 ? -1 : 1,
      maxHp: Math.round(BASE_MAX_HP * spec.hpMultiplier * HORDE.enemyHpScale),
      style: this.pickStyle(),
      stats: enemyStats(rank, this.wave, this.player.stats),
    });
    const ai = new SparringAI('ai_brawler', this.random, rankSkill(rank));
    ai.setWaiting(true);
    const enemy: HordeEnemy = { fighter, rank, ai, downSec: null };
    this.enemies.push(enemy);
    this.events.push({ type: 'arrived', enemy });
    this.turnTimerSec = 0;
  }

  private pickStyle(): FightingStyle {
    return STYLE_IDS[Math.floor(this.random() * STYLE_IDS.length)];
  }

  private remove(enemy: HordeEnemy): void {
    this.enemies.splice(this.enemies.indexOf(enemy), 1);
    this.sim.removeFighter(enemy.fighter);
    this.events.push({ type: 'left', enemy });
  }

  /** Lets only the closest few enemies attack at a time. The rest circle until their turn. */
  private shareTurns(): void {
    this.turnTimerSec -= STEP_SEC;
    if (this.turnTimerSec > 0) {
      return;
    }
    this.turnTimerSec = HORDE.attackTurnSec;
    const distance = ({ fighter }: HordeEnemy): number => Math.abs(fighter.x - this.player.x);
    const { attacking } = crowdLimits(this.wave);
    this.standing
      .sort((a, b) => distance(a) - distance(b))
      .forEach(({ ai }, i) => ai.setWaiting(i >= attacking));
  }

  private checkForKnockouts(): void {
    if (!this.isPlayerActive) {
      return;
    }
    for (const enemy of this.standing) {
      if (enemy.fighter.hp <= 0) {
        enemy.downSec = 0;
        this.knockouts += 1;
        this.turnTimerSec = 0;
        this.sim.freeze(ENEMY_KO_FREEZE_SEC);
        this.events.push({ type: 'knocked_out', enemy });
      }
    }

    if (this.player.hp <= 0) {
      this.sim.cancelGrapples();
      for (const { fighter } of this.standing) {
        fighter.setVictory();
      }
      this.sim.freeze(KO_FREEZE_SEC);
      this.setPhase('ko', KO_SEC);
    } else if (this.phase === 'fight' && this.enemiesLeft === 0) {
      const heal = this.wave % HORDE.wavesPerBreak === 0 ? HORDE.healAtBreak : HORDE.healAfterWave;
      const { hp, maxHp } = this.player;
      this.player.hp = Math.min(maxHp, Math.round(hp + maxHp * heal));
      this.setPhase('cleared', CLEARED_SEC);
    }
  }
}
