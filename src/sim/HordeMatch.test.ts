import { describe, expect, it } from 'vitest';
import { SparringAI } from '../ai/SparringAI';
import { BASE_MAX_HP } from '../data/gameDesign';
import { crowdLimits, enemyStats, HORDE, hordeWave } from '../data/hordeWaves';
import { FightSim } from './FightSim';
import { HordeMatch, type HordePhase } from './HordeMatch';
import { neutralInput } from './input';
import { seededRandom } from './random';
import { addFighter, noLuck, press, STAGE } from './testHelpers';

function horde(random: () => number = noLuck) {
  const sim = new FightSim(STAGE, { random });
  const player = addFighter(sim, 'p1', 1, 0);
  return { sim, player, match: new HordeMatch(sim, player, random) };
}

function stepUntil(match: HordeMatch, phase: HordePhase, eachStep: () => void = () => {}): void {
  for (let i = 0; match.phase !== phase; i++) {
    expect(i).toBeLessThan(6000);
    eachStep();
    match.step(neutralInput());
  }
}

/** Knocks out every enemy as soon as it arrives. */
function clearWave(match: HordeMatch): void {
  stepUntil(match, 'fight');
  stepUntil(match, 'cleared', () => {
    match.player.hp = match.player.maxHp;
    for (const { fighter } of match.enemies) {
      fighter.hp = 0;
    }
  });
}

describe('hordeWave', () => {
  it('starts with grunts and brings in the stronger ranks', () => {
    expect(hordeWave(1)).toEqual(['grunt', 'grunt']);
    expect(hordeWave(4)).toEqual(['grunt', 'grunt', 'minion', 'minion', 'warrior']);
    expect(hordeWave(5).at(-1)).toBe('elite');
  });

  it('never has more than one elite or grows past the limit', () => {
    for (let wave = 1; wave <= 60; wave++) {
      const ranks = hordeWave(wave);
      expect(ranks).toHaveLength(Math.min(HORDE.maxWaveSize, wave + 1));
      expect(ranks.filter((rank) => rank === 'elite').length).toBeLessThanOrEqual(1);
    }
  });

  it('makes enemies stronger over time and with the player', () => {
    const none = { speed: 0, strength: 0, endurance: 0, intuition: 0 };
    expect(enemyStats('warrior', 1, none).strength).toBe(0);
    expect(enemyStats('warrior', 13, none).strength).toBe(3);
    expect(enemyStats('elite', 1, { ...none, strength: 5 }).strength).toBe(6);
    expect(enemyStats('elite', 90, none).strength).toBe(10);
  });
});

describe('HordeMatch', () => {
  it('brings enemies in from both sides, up to the crowd limit', () => {
    const { match, player } = horde();
    stepUntil(match, 'fight');
    expect(match.enemiesLeft).toBe(2);
    for (let i = 0; i < 60; i++) {
      match.step(neutralInput());
    }
    const sides = match.enemies.map(({ fighter }) => Math.sign(fighter.x - player.x));
    expect(sides.sort()).toEqual([-1, 1]);
    expect(match.enemies[0].fighter.maxHp).toBe(Math.round(BASE_MAX_HP * 0.65 * HORDE.enemyHpScale));
  });

  it('keeps enemies on the page when the player stands at an edge', () => {
    const { match, player } = horde();
    player.x = 840;
    stepUntil(match, 'fight');
    for (let i = 0; i < 60; i++) {
      match.step(neutralInput());
    }
    expect(match.enemies).toHaveLength(2);
    for (const { fighter } of match.enemies) {
      expect(fighter.x).toBeLessThan(player.x);
    }
  });

  it('heals the player after a wave and moves on', () => {
    const { match, player } = horde();
    stepUntil(match, 'fight');
    match.step(neutralInput());
    match.step(neutralInput());
    player.hp = 50;
    stepUntil(match, 'cleared', () => match.enemies.forEach(({ fighter }) => (fighter.hp = 0)));
    expect(player.hp).toBe(50 + player.maxHp * HORDE.healAfterWave);
    expect(match.knockouts).toBe(2);
    expect(match.wavesCleared).toBe(1);
    stepUntil(match, 'intro');
    expect(match.wave).toBe(2);
    expect(match.enemiesLeft).toBe(3);
  });

  it('pauses for a break after every third wave, with a new crate', () => {
    const { match, sim } = horde();
    const crate = sim.obstacles.props.find(({ kind }) => kind === 'crate')!;
    crate.hp = 0;
    for (let wave = 1; wave <= 3; wave++) {
      clearWave(match);
    }
    stepUntil(match, 'break');
    expect(crate.hp).toBeGreaterThan(0);
    match.step(neutralInput());
    expect(match.phase).toBe('break');
    match.startNextWave();
    expect(match.wave).toBe(4);
  });

  it('lets only some enemies attack at once', () => {
    let fightsWithAttacks = 0;
    for (let seed = 1; seed <= 20; seed++) {
      const { match, player } = horde(seededRandom(seed));
      const stepSafely = () => {
        player.hp = player.maxHp;
        match.step(neutralInput());
      };
      for (let wave = 1; wave <= 2; wave++) {
        clearWave(match);
        stepUntil(match, 'intro');
      }
      stepUntil(match, 'fight');
      for (let i = 0; i < 100; i++) {
        stepSafely();
      }
      expect(match.enemies).toHaveLength(crowdLimits(3).onPage);
      const attackers = new Set<string>();
      for (let i = 0; i < 90; i++) {
        stepSafely();
        for (const { fighter } of match.enemies) {
          if (fighter.action === 'attack') {
            attackers.add(fighter.id);
          }
        }
      }
      expect(attackers.size).toBeLessThanOrEqual(crowdLimits(3).attacking);
      fightsWithAttacks += attackers.size > 0 ? 1 : 0;
    }
    // An enemy can hang back for the whole second and a half, but most fights see an attack.
    expect(fightsWithAttacks).toBeGreaterThanOrEqual(15);
  });

  it('ends when the player falls, and starts over cleanly', () => {
    const { match, player, sim } = horde();
    clearWave(match);
    stepUntil(match, 'fight');
    match.step(neutralInput());
    player.hp = 0;
    match.step(neutralInput());
    expect(match.phase).toBe('ko');
    stepUntil(match, 'over');
    match.step(press({ moveX: 1 }));
    expect(match.phase).toBe('over');
    expect(match.wavesCleared).toBe(1);

    match.restart();
    expect(match.wave).toBe(1);
    expect(match.knockouts).toBe(0);
    expect(sim.fighters).toEqual([player]);
    expect(player.hp).toBe(player.maxHp);
  });

  // The balance numbers are guesses, so this only guards against waves nobody could get through
  it('can be played by the sparring AI past wave 1 but not forever', () => {
    for (let seed = 1; seed <= 5; seed++) {
      const random = seededRandom(seed * 7919);
      const { match, player, sim } = horde(random);
      const bot = new SparringAI('ai_brawler', random);
      for (let i = 0; i < 60 * 60 * 10 && match.phase !== 'over'; i++) {
        const opponent = sim.nearestOpponent(player);
        match.step(opponent ? bot.computeInput(1 / 60, player, opponent) : neutralInput());
        if (match.phase === 'break') {
          match.startNextWave();
        }
      }
      expect(match.phase).toBe('over');
      expect(match.wave).toBeGreaterThan(1);
    }
  });
});
