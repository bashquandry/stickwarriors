import { describe, expect, it } from 'vitest';
import { LEVELS, powerToStat } from '../data/career';
import { emptyStats } from '../data/gameDesign';
import { Career, type Spending } from './Career';
import { readTestSettings } from './testSettings';

const spend = (patch: Partial<Spending['powers']> & { skill?: number }): Spending => {
  const { skill = 0, ...powers } = patch;
  return { powers: { ...emptyStats(), ...powers }, skill };
};

function started(points = 0): Career {
  const career = new Career();
  career.startLevel(1);
  career.points = points;
  return career;
}

/** Fights a whole level, winning the first `wins` fights. */
function playLevel(career: Career, wins: number) {
  if (career.step === 'pick_style') {
    career.pickStyle(career.style);
  }
  for (let i = 1; i < 5; i++) {
    expect(career.finishFight(i <= wins)).toBeNull();
    expect(career.step).toBe('between');
    career.goToFight();
  }
  return career.finishFight(wins === 5)!;
}

describe('levels', () => {
  it('moves on after three wins, and repeats the level after fewer', () => {
    const career = started();
    expect(playLevel(career, 2)).toMatchObject({ level: 1, wins: 2, hasPassed: false });
    expect([career.level, career.step, career.fight, career.wins]).toEqual([1, 'fight', 1, 0]);
    expect(playLevel(career, 3)).toMatchObject({ level: 1, wins: 3, hasPassed: true });
    expect([career.level, career.step]).toEqual([2, 'pick_style']);
  });

  it('plays all five fights even when the level is already won', () => {
    const career = started();
    expect(playLevel(career, 5).wins).toBe(5);
  });

  it('opens every level for another go once the last one is beaten', () => {
    const career = started();
    for (let level = 1; level < LEVELS; level++) {
      playLevel(career, 3);
    }
    expect(playLevel(career, 4)).toMatchObject({ level: LEVELS, isGameBeaten: true });
    expect([career.step, career.isBeaten]).toEqual(['pick_level', true]);
    career.startLevel(3);
    career.pickStyle('karate');
    expect(playLevel(career, 5)).toMatchObject({ level: 3, isGameBeaten: false });
    expect([career.step, career.bestIn(3)]).toEqual(['pick_level', 5]);
  });

  it('eases off after a failed level, and never for a first try', () => {
    const career = started();
    const { skill } = career.plan;
    playLevel(career, 0);
    expect(career.plan.skill).toBeLessThan(skill);
    playLevel(career, 3);
    expect(career.plan.skill).toBe(skill);
  });

  it('goes back to the next fight after training', () => {
    const career = started();
    career.finishFight(false);
    expect(career.lockedIn('street').has('combo_kicks')).toBe(true);
    career.startTraining();
    expect(career.lockedIn('street').has('combo_kicks')).toBe(false);
    career.goToFight();
    expect([career.step, career.fight]).toEqual(['fight', 2]);
  });
});

describe('points', () => {
  it('pays for each different move, twice for the newest ones, and half in training', () => {
    const career = started();
    const moves = new Set(['jab', 'cross', 'lower_kick'] as const);
    expect(career.score(moves, false)).toBe(3);
    career.points = 50;
    career.spend(spend({ skill: 10 }));
    expect(career.score(moves, false)).toBe(4);
    expect(career.score(moves, true)).toBe(2);
  });

  it('keeps what is left over, and never fills more than a level allows', () => {
    const career = started(63);
    career.spend(spend({ speed: 12 }));
    expect([career.powers.speed, career.filledIn('speed'), career.points]).toEqual([10, 10, 13]);
    expect(career.roomIn('speed')).toBe(0);
    playLevel(career, 3);
    expect([career.roomIn('speed'), career.filledIn('speed'), career.powers.speed]).toEqual([10, 0, 10]);
  });

  it('only fills empty slots when a level is repeated', () => {
    const career = started(50);
    career.spend(spend({ strength: 6 }));
    playLevel(career, 1);
    expect(career.roomIn('strength')).toBe(4);
  });

  it('teaches one move for each full skill bar as the skill bar fills, and keeps its place between levels', () => {
    const career = started(75);
    expect(career.spend(spend({ skill: 9 })).moves).toEqual([]);
    playLevel(career, 3);
    career.pickStyle('street');
    expect(career.skillFilled).toBe(9);
    expect(career.spend(spend({ skill: 1 })).moves).toEqual(['lower_kick']);
    expect([career.learnedIn('street'), career.learnedIn('karate')]).toEqual([1, 0]);
    expect(career.lockedIn('street').has('lower_kick')).toBe(false);
    expect(career.lockedIn('street').has('high_kick')).toBe(true);
  });

  it('fills two skill slots for the price of one power slot', () => {
    const career = started(11);
    career.spend(spend({ skill: 10 }));
    expect([career.skillFilled, career.points]).toEqual([4, 1]);
  });

  it('tells when a power can be felt: at 7, and at each plus', () => {
    const career = started(500);
    expect(career.spend(spend({ speed: 6 })).steps).toEqual([]);
    expect(career.spend(spend({ speed: 1 })).steps).toEqual([{ stat: 'speed', isPlus: false }]);
    expect(career.spend(spend({ speed: 3, strength: 10 })).steps).toEqual([
      { stat: 'speed', isPlus: true },
      { stat: 'strength', isPlus: true },
    ]);
    const felt = [6, 7, 10, 16, 17, 20, 50].map((slots) => powerToStat('speed', slots));
    expect(felt[0]).toBe(0);
    expect(felt[2]).toBe(felt[3]);
    expect([...new Set(felt)]).toEqual([...new Set(felt)].sort((a, b) => a - b));
  });
});

it('gives opponents the same share of their style as the player has of theirs', () => {
  const career = started(5000);
  const learned = (learnedOffset: number, style: 'street' | 'kung_fu') => career.buildOpponent({ ...career.plan, learnedOffset }, style).learned;
  expect([learned(-0.2, 'street'), learned(0, 'street')]).toEqual([0, 0]);
  career.spend(spend({ skill: 150 }));
  expect([learned(0, 'street'), learned(0, 'kung_fu'), learned(0.2, 'street')]).toEqual([15, 20, 15]);
  expect(career.skillLeft).toBe(0);
});

describe('saving', () => {
  it('comes back the same', () => {
    const career = started(80);
    career.spend(spend({ speed: 3, skill: 11 }));
    playLevel(career, 4);
    career.pickStyle('muay_thai');
    career.finishFight(true);
    const saved: unknown = JSON.parse(JSON.stringify(career));
    expect(JSON.parse(JSON.stringify(Career.read(saved)))).toEqual(saved);
  });

  it('starts from nothing where a save is damaged', () => {
    for (const saved of [null, 'x', { level: 99, fight: -4, wins: 50, step: 'pick_level', style: 'boxing', styles: { street: 3 }, levels: 'x', powers: { speed: 999 } }]) {
      const career = Career.read(saved);
      expect(career.level).toBeLessThanOrEqual(LEVELS);
      expect([career.fight, career.wins, career.step]).toEqual([1, 0, 'fight']);
      expect(career.style).toBe('street');
      expect(career.powers.speed).toBeLessThanOrEqual(50);
    }
  });
});

it('grows opponents with the player, a little under or over', () => {
  const career = started(1000);
  career.spend(spend({ speed: 10, strength: 10, endurance: 10, intuition: 10 }));
  const strengthAt = (power: number) =>
    career.buildOpponent({ ...career.plan, power }, 'street').stats.strength;
  expect(strengthAt(0.5)).toBe(0);
  expect(strengthAt(0.8)).toBeLessThan(career.stats.strength);
  expect(strengthAt(1)).toBe(career.stats.strength);
});

it('reads the testing shortcuts from the address', () => {
  expect(readTestSettings('')).toEqual({ pointsPerSlot: 5, isAllOpen: false });
  expect(readTestSettings('?points=1&unlock')).toEqual({ pointsPerSlot: 1, isAllOpen: true });
  expect(readTestSettings('?points=-3').pointsPerSlot).toBe(5);
});
