import { describe, expect, it } from 'vitest';
import { BASE_MAX_HP, GRAPPLE_MOVES } from '../data/gameDesign';
import { STYLE_IDS, STYLES } from '../data/styles';
import type { AimSpot, FightingStyle, RightStickSector } from '../types';
import { FightSim, type FightEvent } from './FightSim';
import { seededRandom } from './random';
import { addFighter, noLuck, press, run, STAGE } from './testHelpers';

const GRAB = press({ grabJustPressed: true });
const at = (rightStickAttack: RightStickSector) => press({ rightStickAttack });
const SECTORS: readonly [AimSpot, RightStickSector][] = [
  ['hit_high', 'uppercut'],
  ['hit_mid', 'straight_punch'],
  ['hit_low', 'low_punch'],
  ['kick_high', 'high_kick'],
  ['kick_mid', 'straight_kick'],
  ['kick_low', 'stomp'],
];
const landed = (events: FightEvent[]): string[] =>
  events.map((event) => (event.type === 'grapple' ? event.move : event.type));

/** Two opponents close enough to grab each other. */
function duel(style: FightingStyle = 'street', random = noLuck) {
  const sim = new FightSim(STAGE, { random });
  const a = addFighter(sim, 'a', 1, -30, { style });
  return { sim, a, b: addFighter(sim, 'b', 2, 30) };
}

function holding(style: FightingStyle = 'street') {
  const fight = duel(style);
  expect(landed(run(fight.sim, 18, { a: GRAB }))).toEqual(['hold']);
  expect([fight.a.action, fight.b.action]).toEqual(['grapple', 'grabbed']);
  return fight;
}

describe('a hold', () => {
  const choices = STYLE_IDS.flatMap((style) =>
    SECTORS.map(([spot, sector]) => ({ style, spot, sector, move: STYLES[style].grapples[spot] })),
  );

  it.each(choices)('$style does a $move from $spot', ({ style, sector, move }) => {
    const { sim, a, b } = holding(style);
    const events = run(sim, 36, { a: at(sector) });
    expect(landed(events)).toEqual([move]);
    const { damage, keepsHold, isThrow } = GRAPPLE_MOVES[move];
    expect(b.hp).toBe(BASE_MAX_HP - damage);
    expect(b.y).toBeLessThanOrEqual(STAGE.groundY);
    if (keepsHold) {
      expect([a.action, b.action]).toEqual(['grapple', 'grabbed']);
    } else {
      expect(a.holdGrip).toBeNull();
      expect(b.action).not.toBe('grabbed');
    }
    run(sim, 30);
    expect(b.isFloored).toBe(isThrow === true);
  });

  it('gives each style a different set', () => {
    const sets = STYLE_IDS.map((style) => JSON.stringify(STYLES[style].grapples));
    expect(new Set(sets).size).toBe(STYLE_IDS.length);
  });

  it('lets one move follow another, and remembers a press made during one', () => {
    const { sim, b } = holding();
    run(sim, 4, { a: at('straight_punch') });
    const events = run(sim, 60, { a: at('body_shot') });
    expect(landed(events)).toEqual(['gut_punch', 'suplex']);
    expect(b.isFloored).toBe(true);
  });

  it('breaks on its own, and sooner when the held fighter keeps pressing', () => {
    const stepsToBreak = (style: FightingStyle, pressEvery: number): number => {
      const { sim, a, b } = holding(style);
      let steps = 0;
      while (b.action === 'grabbed' && steps < 200) {
        run(sim, 1, steps % pressEvery === 0 ? { b: at('straight_punch') } : {});
        steps += 1;
      }
      expect(a.action).toBe('hitstun');
      run(sim, 30);
      expect([a.action, b.action]).toEqual(['idle', 'idle']);
      expect(b.x - a.x).toBeGreaterThan(60);
      return steps;
    };
    const alone = stepsToBreak('muay_thai', Infinity);
    expect(alone).toBeGreaterThan(75);
    expect(stepsToBreak('muay_thai', 10)).toBeLessThan(alone * 0.65);
    expect(stepsToBreak('street', Infinity)).toBeLessThan(alone - 15);
  });

  it('ends when the held fighter is knocked out', () => {
    const { sim, a, b } = holding();
    b.hp = 5;
    run(sim, 40, { a: at('straight_punch') });
    expect([a.action, b.action]).toEqual(['idle', 'ko']);
  });

  it('spins a held opponent off balance', () => {
    const { sim, b } = holding('taekwondo');
    run(sim, 20, { a: at('uppercut') });
    expect(b.stumble).toBe('turned');
  });

  it('gives each style its own flip', () => {
    const flips = STYLE_IDS.map((style) => STYLES[style].grapples.hit_low);
    expect(new Set(flips).size).toBe(STYLE_IDS.length);
  });

  it.each(STYLE_IDS)('leaves the opponent in reach of a ground move after a %s flip', (style) => {
    const { sim, a, b } = holding(style);
    run(sim, 60, { a: at('low_punch') });
    expect(b.isFloored).toBe(true);
    expect(sim.canGrab(a)).toBe(true);
  });

  it.each(['suplex', 'roll_throw'] as const)('makes room for a %s with a wall behind', (move) => {
    const { sim, a, b } = duel(move === 'suplex' ? 'street' : 'taekwondo');
    a.x = STAGE.worldLeft + 55;
    b.x = a.x + 60;
    run(sim, 18, { a: GRAB });
    run(sim, 60, { a: at(move === 'suplex' ? 'low_punch' : 'stomp') });
    expect(b.isFloored).toBe(true);
    expect(b.x).toBeGreaterThanOrEqual(STAGE.worldLeft + 24);
    expect(a.x - b.x).toBeGreaterThan(60);
  });

  it('leaves a tripped opponent lying with their head away from the attacker', () => {
    const { sim, a, b } = holding('taekwondo');
    run(sim, 60, { a: at('low_punch') });
    expect(b.isFloored).toBe(true);
    expect(b.x).toBeLessThan(a.x);
    expect(b.facing).toBe(1);
  });
});

describe('an opponent stunned on the ground', () => {
  function floored(style: FightingStyle = 'street') {
    const fight = holding(style);
    run(fight.sim, 55, { a: at('low_punch') });
    expect(fight.b.isFloored).toBe(true);
    return fight;
  }

  it('gets up after about two seconds', () => {
    const { sim, b } = floored();
    expect(b.getHurtBox()).toBeNull();
    run(sim, 80);
    expect(b.isFloored).toBe(true);
    run(sim, 40);
    expect(b.action).toBe('idle');
  });

  it('is pounded four times after a grab', () => {
    const { sim, a, b } = floored();
    const before = b.hp;
    const { facing } = b;
    expect(sim.canGrab(a)).toBe(true);
    const events = run(sim, 60, { a: GRAB });
    while (events.length < 4) {
      events.push(...run(sim, 1));
    }
    expect(b.facing).toBe(facing);
    run(sim, 40);
    expect(events.map((e) => e.type === 'grapple' && [e.move, e.isLastHit])).toEqual([
      ['ground_pound', false],
      ['ground_pound', false],
      ['ground_pound', false],
      ['ground_pound', true],
    ]);
    expect(b.hp).toBe(before - 4 * GRAPPLE_MOVES.ground_pound.damage);
    expect(a.action).toBe('idle');
    expect(Math.abs(a.x - b.x)).toBeGreaterThan(38);
    expect(b.isFloored).toBe(false);
  });

  it('is finished with one punch in karate, also when grab is pressed during the throw', () => {
    const { sim, b } = holding('karate');
    run(sim, 32, { a: at('low_punch') });
    const events = run(sim, 70, { a: GRAB });
    expect(landed(events)).toEqual(['down_punch']);
    expect(b.hp).toBe(BASE_MAX_HP - GRAPPLE_MOVES.hip_throw.damage - GRAPPLE_MOVES.down_punch.damage);
  });

  it('is let go at a knockout', () => {
    const { sim, a, b } = floored();
    b.hp = 8;
    expect(run(sim, 100, { a: GRAB })).toHaveLength(2);
    expect(b.action).toBe('ko');
    expect(a.action).toBe('idle');
  });

  /** Puts `b` on the ground, then grabs next to them from `offsetX` away. */
  function finishFrom(offsetX: number, style: FightingStyle, pick: () => number) {
    let random = noLuck;
    const { sim, a, b } = duel(style, () => random());
    run(sim, 18, { a: GRAB });
    run(sim, 70, { a: at('stomp') });
    expect(b.isFloored).toBe(true);
    a.x = b.x + offsetX;
    random = pick;
    const before = b.hp;
    const events = run(sim, 110, { a: GRAB });
    return { a, b, events, damage: before - b.hp };
  }

  it.each(STYLE_IDS)('gets one of three moves at random in %s', (style) => {
    const own = STYLES[style].groundMove;
    const picked = [0, 0.4, 0.8].map((chance) => landed(finishFrom(40, style, () => chance).events));
    expect(picked).toEqual([
      ['head_smash', 'head_smash', 'head_smash'],
      ['ground_stomp'],
      own === 'ground_pound' ? [own, own, own, own] : [own],
    ]);
  });

  it.each([-90, -30, 0, 30, 90])('is smashed or stomped from %d px away', (offsetX) => {
    for (const [chance, damage] of [
      [0, 3 * GRAPPLE_MOVES.head_smash.damage],
      [0.4, GRAPPLE_MOVES.ground_stomp.damage],
    ]) {
      const result = finishFrom(offsetX, 'street', () => chance);
      expect(result.damage).toBe(damage);
      expect(result.a.action).toBe('idle');
      expect(result.b.isFloored).toBe(false);
    }
  });

  it('gets the same moves on both devices of an online match', () => {
    const picks = (seed: number): string[] => {
      const random = seededRandom(seed);
      return Array.from({ length: 12 }, () => landed(finishFrom(40, 'street', random).events)[0]);
    };
    expect(picks(5)).toEqual(picks(5));
    expect(new Set(picks(5)).size).toBe(3);
  });
});
