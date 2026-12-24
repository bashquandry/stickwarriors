import type { SkillStats } from '../types';
import { ENEMY_RANKS, MAX_STAT, type EnemyRankId } from './gameDesign';

/**
 * Horde balance.
 *
 * GUESSED: every number in this file is a first guess. They were only checked by letting the
 * sparring AI play as the player (see HordeMatch.test.ts), so expect to change them after real
 * play. The multipliers for each rank come from ENEMY_RANKS and are not guesses.
 */
export const HORDE = {
  /** Applied on top of each rank's health, so a crowd doesn't take as long as that many duels. */
  enemyHpScale: 0.45,
  firstWaveSize: 2,
  /** Each wave adds one enemy until it reaches this many. */
  maxWaveSize: 10,
  /** An Elite leads every wave whose number divides by this. */
  eliteEveryWaves: 5,
  /** Enemies gain a point in every Skill each time this many waves pass, scaled by rank. */
  wavesPerSkillPoint: 4,
  /** Skill Points are handed out, and the crate is replaced, each time this many waves pass. */
  wavesPerBreak: 3,
  /** Share of full health the player gets back after a wave, and after a wave with a break. */
  healAfterWave: 0.3,
  healAtBreak: 0.6,
  /** How far from the player enemies arrive. */
  spawnDistancePx: 460,
  spawnGapSec: 0.7,
  /** How long an attacker keeps its turn before the closest enemies are picked again. */
  attackTurnSec: 1.8,
} as const;

/** How many enemies can be on the page at once, and how many of those can attack. (GUESSED) */
export function crowdLimits(wave: number): { onPage: number; attacking: number } {
  if (wave <= 2) {
    return { onPage: 2, attacking: 1 };
  }
  if (wave <= 7) {
    return { onPage: 3, attacking: 2 };
  }
  return { onPage: 4, attacking: wave <= 11 ? 2 : 3 };
}

/** The enemies in a wave, in the order they arrive: weakest first, an Elite last. (GUESSED) */
export function hordeWave(wave: number): EnemyRankId[] {
  const size = Math.min(HORDE.maxWaveSize, HORDE.firstWaveSize + wave - 1);
  const elites = wave % HORDE.eliteEveryWaves === 0 ? (ENEMY_RANKS.elite.maxPerRound ?? 1) : 0;
  const warriors = Math.min(size - elites, Math.max(0, Math.floor((wave - 2) / 2)));
  const minions = Math.min(size - elites - warriors, Math.floor(wave / 2));
  const grunts = size - elites - warriors - minions;
  return [
    ...Array<EnemyRankId>(grunts).fill('grunt'),
    ...Array<EnemyRankId>(minions).fill('minion'),
    ...Array<EnemyRankId>(warriors).fill('warrior'),
    ...Array<EnemyRankId>(elites).fill('elite'),
  ];
}

/** How well a rank fights, where 1 is the Arena rival. */
export function rankSkill(rank: EnemyRankId): number {
  const { skillScale, skillMatchBonus } = ENEMY_RANKS[rank];
  return skillScale + skillMatchBonus;
}

/** A rank's share of the player's own Skills, plus what every enemy has gained by this wave. */
export function enemyStats(rank: EnemyRankId, wave: number, player: SkillStats): SkillStats {
  const gained = Math.floor((wave - 1) / HORDE.wavesPerSkillPoint);
  const scale = (points: number): number =>
    Math.min(MAX_STAT, Math.round((points + gained) * rankSkill(rank)));
  return {
    speed: scale(player.speed),
    strength: scale(player.strength),
    endurance: scale(player.endurance),
    intuition: scale(player.intuition),
  };
}
