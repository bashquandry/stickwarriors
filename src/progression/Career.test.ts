import { describe, expect, it } from 'vitest';
import { POINTS, powerToStat } from '../data/career';
import { ZONES, type ZoneId } from '../data/places';
import { emptyStats } from '../data/gameDesign';
import { Career, type Spending } from './Career';
import { readTestSettings } from './testSettings';

const spend = (patch: Partial<Spending['powers']> & { skill?: number }): Spending => {
  const { skill = 0, ...powers } = patch;
  return { powers: { ...emptyStats(), ...powers }, skill };
};

function started(points = 0): Career {
  const career = new Career(5);
  career.startZone('schoolyard');
  career.points = points;
  return career;
}

/** Fights a whole zone, winning the first `wins` fights. */
function playZone(career: Career, wins: number) {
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

/** Goes to a zone in a style and wins there. */
function clear(career: Career, zone: ZoneId) {
  career.startZone(zone);
  return playZone(career, 3);
}

describe('zones', () => {
  it('asks for a zone first, and then again after three wins', () => {
    expect(new Career().step).toBe('pick_zone');
    const career = started();
    expect(playZone(career, 3)).toEqual({ zone: 'schoolyard', wins: 3, hasPassed: true, opensModes: false });
    expect([career.step, career.hasCleared('schoolyard'), career.bestIn('schoolyard')]).toEqual(['pick_zone', true, 3]);
  });

  it('repeats the zone after fewer wins', () => {
    const career = started();
    expect(playZone(career, 2)).toMatchObject({ zone: 'schoolyard', wins: 2, hasPassed: false });
    expect([career.zone, career.step, career.fight, career.wins]).toEqual(['schoolyard', 'fight', 1, 0]);
    expect(career.hasCleared('schoolyard')).toBe(false);
  });

  it('can be fought in any order, always starting as a street fighter', () => {
    for (const { id } of ZONES) {
      const career = new Career();
      career.startZone(id);
      expect([career.zone, career.step, career.style, career.opponentStyle(0)]).toEqual([id, 'fight', 'street', 'street']);
      playZone(career, 3);
      career.startZone('schoolyard');
      expect(career.step).toBe('pick_style');
    }
  });

  it('plays all five fights even when the zone is already won', () => {
    expect(playZone(started(), 5).wins).toBe(5);
  });

  it('opens the free modes once every zone is cleared, in whatever order, and only says so once', () => {
    const career = new Career();
    expect(clear(career, 'underground').opensModes).toBe(false);
    expect(clear(career, 'underground').opensModes).toBe(false);
    expect(clear(career, 'schoolyard').opensModes).toBe(false);
    expect(career.areModesOpen).toBe(false);
    expect(clear(career, 'streets').opensModes).toBe(true);
    expect(career.areModesOpen).toBe(true);
    expect(clear(career, 'streets').opensModes).toBe(false);
  });

  it('brings three street fighters at once after three zones, counting replays', () => {
    const career = new Career();
    const crowd = (): number => {
      career.startZone('schoolyard');
      if (career.step === 'pick_style') {
        career.pickStyle('street');
      }
      career.fight = 3;
      const { opponents } = career.plan;
      career.fight = 1;
      playZone(career, 3);
      return opponents;
    };
    expect([crowd(), crowd(), crowd(), crowd()]).toEqual([2, 2, 2, 3]);
  });

  it('eases off after a failed zone, and never for a first try', () => {
    const career = started();
    const { skill } = career.plan;
    playZone(career, 0);
    expect(career.plan.skill).toBeLessThan(skill);
    playZone(career, 3);
    career.startZone('streets');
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
  it('pays for each different move, twice for the newest ones, and a third in training', () => {
    const career = started();
    const moves = new Set(['jab', 'cross', 'lower_kick'] as const);
    expect(career.score(moves, false)).toBe(3);
    career.points = 50;
    career.spend(spend({ skill: 10 }));
    expect(career.score(moves, false)).toBe(4);
    expect(career.score(moves, true)).toBe(2);
  });

  it('keeps what is left over, and never fills more than one go at a zone allows', () => {
    const career = started(63);
    career.spend(spend({ speed: 12 }));
    expect([career.powers.speed, career.filledIn('speed'), career.points]).toEqual([10, 10, 13]);
    expect(career.roomIn('speed')).toBe(0);
    clear(career, 'streets');
    career.startZone('underground');
    expect([career.roomIn('speed'), career.filledIn('speed'), career.powers.speed]).toEqual([10, 0, 10]);
  });

  it('pays in full when a zone is fought again, up to five pluses', () => {
    const career = started(1000);
    for (let go = 1; go <= 6; go++) {
      career.spend(spend({ strength: 10 }));
      expect(career.powers.strength).toBe(Math.min(50, go * 10));
      clear(career, 'schoolyard');
      career.startZone('schoolyard');
    }
    expect(career.roomIn('strength')).toBe(0);
  });

  it('teaches a set of moves for each full skill bar as the skill bar fills, and keeps its place between zones', () => {
    const career = started(75);
    expect(career.spend(spend({ skill: 9 })).moves).toEqual([]);
    playZone(career, 3);
    career.startZone('streets');
    career.pickStyle('street');
    expect(career.skillFilled).toBe(9);
    expect(career.spend(spend({ skill: 1 })).moves).toEqual(['lower_kick', 'high_kick']);
    expect([career.learnedIn('street'), career.learnedIn('karate')]).toEqual([1, 0]);
    expect(career.lockedIn('street').has('lower_kick')).toBe(false);
    expect(career.lockedIn('street').has('slide_attack')).toBe(true);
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

describe('saving', () => {
  it('comes back the same', () => {
    const career = started(80);
    career.spend(spend({ speed: 3, skill: 11 }));
    playZone(career, 4);
    career.startZone('underground');
    career.pickStyle('muay_thai');
    career.finishFight(true);
    const saved: unknown = JSON.parse(JSON.stringify(career));
    expect(JSON.parse(JSON.stringify(Career.read(saved)))).toEqual(saved);
  });

  it('starts from nothing where a save is damaged', () => {
    for (const saved of [
      null,
      'x',
      { zone: 'moon', fight: -4, wins: 50, step: 'x', style: 'boxing', styles: { street: 3 }, zones: 'x', powers: { speed: 999 } },
      { level: 99, fight: -4, wins: 50, step: 'pick_level', style: 'boxing', styles: { street: 3 }, levels: 'x', powers: { speed: 999 } },
    ]) {
      const career = Career.read(saved);
      expect([career.zone, career.fight, career.wins, career.step]).toEqual(['schoolyard', 1, 0, 'pick_zone']);
      expect(career.style).toBe('street');
      expect(career.powers.speed).toBeLessThanOrEqual(50);
    }
  });
});

describe('a save from when there were levels', () => {
  const powers = { speed: 22, strength: 14, endurance: 9, intuition: 3 };
  const filled = { speed: 4, strength: 2, endurance: 0, intuition: 0 };
  const save = (level: number, bests: readonly number[], patch: object = {}): object => ({
    level, fight: 3, wins: 1, attempt: 6, failures: 0, step: 'between', style: 'karate', isBeaten: false, points: 5, powers,
    levels: Array.from({ length: 10 }, (_, i) => ({ filled, best: bests[i] ?? 0 })),
    styles: { karate: { isKnown: true, slots: 12, isTrained: true } },
    ...patch,
  });

  it('carries on in the zone that was the level', () => {
    const career = Career.read(save(2, [4]));
    expect([career.zone, career.fight, career.wins, career.step, career.style]).toEqual(['streets', 3, 1, 'between', 'karate']);
    expect([career.hasCleared('schoolyard'), career.hasCleared('streets')]).toEqual([true, false]);
    expect([career.powers, career.points, career.learnedIn('karate'), career.filledIn('speed')]).toEqual([powers, 5, 1, 4]);
  });

  it('asks for a zone when the next level was about to start', () => {
    const career = Career.read(save(2, [3], { step: 'pick_style', fight: 1, wins: 0 }));
    expect([career.step, career.hasCleared('schoolyard')]).toEqual(['pick_zone', true]);
    const failed = Career.read(save(2, [3, 1], { step: 'pick_style', fight: 1, wins: 0, failures: 1 }));
    expect([failed.step, failed.zone]).toEqual(['pick_style', 'streets']);
  });

  it('asks for a zone, and has every mode open, past the levels that are zones now', () => {
    const career = Career.read(save(5, [3, 4, 5, 3]));
    expect([career.step, career.fight, career.wins, career.areModesOpen]).toEqual(['pick_zone', 1, 0, true]);
    expect([career.powers, career.points]).toEqual([powers, 5]);
  });

  it('keeps the modes open for someone who beat every level, and saves as zones', () => {
    const career = Career.read(save(10, Array(10).fill(3), { step: 'pick_level', isBeaten: true }));
    expect([career.step, career.areModesOpen]).toEqual(['pick_zone', true]);
    const saved: unknown = JSON.parse(JSON.stringify(career));
    expect(saved).not.toHaveProperty('levels');
    expect(JSON.parse(JSON.stringify(Career.read(saved)))).toEqual(saved);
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
  expect(readTestSettings('')).toEqual({ pointsPerSlot: POINTS.perSlot, isAllOpen: false });
  expect(readTestSettings('?points=1&unlock')).toEqual({ pointsPerSlot: 1, isAllOpen: true });
  expect(readTestSettings('?points=-3').pointsPerSlot).toBe(POINTS.perSlot);
});
