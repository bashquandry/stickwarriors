import { describe, expect, it } from 'vitest';
import {
  BASE_MAX_HP,
  BLOCK_DAMAGE_TAKEN,
  GRAPPLE_MOVES,
  KICK_CATCH,
} from '../data/gameDesign';
import { STYLE_IDS, STYLES } from '../data/styles';
import type { InputState, RightStickSector } from '../types';
import { ATTACK_SPECS } from './attackSpecs';
import { FightSim } from './FightSim';
import { varyAttack } from './moveVariety';
import { seededRandom } from './random';
import { addFighter, noLuck, press, run, STAGE } from './testHelpers';

/** Always triggers chance-based rules. */
const allLuck = (): number => 0;
const BLOCK = press({ blockHeld: true });
const strike = (rightStickAttack: RightStickSector): InputState => press({ rightStickAttack });

function duel(random: () => number, gap = 76) {
  const sim = new FightSim(STAGE, { random });
  return { sim, a: addFighter(sim, 'a', 1, -gap / 2), b: addFighter(sim, 'b', 2, gap / 2) };
}

describe('surprise strikes', () => {
  const surprises = STYLE_IDS.flatMap((style) =>
    STYLES[style].surprises.map((surprise) => ({ style, ...surprise })),
  );

  it.each(surprises)('$style sometimes throws a $strike', ({ style, strike, replaces, chance }) => {
    const options = STYLES[style].surprises;
    for (const kind of replaces) {
      expect(varyAttack(kind, options, 60, noLuck)).toBe(kind);
      expect(varyAttack(kind, options, 60, allLuck)).toBe(strike);
    }
    const random = seededRandom(3);
    const tries = 20000;
    let changed = 0;
    for (let i = 0; i < tries; i++) {
      changed += varyAttack(replaces[0], options, 60, random) === strike ? 1 : 0;
    }
    expect(changed / tries).toBeCloseTo(chance, 1.5);
  });

  it('spins into an elbow only when the opponent is right there', () => {
    const { surprises: options } = STYLES.muay_thai;
    expect(varyAttack('jab', options, 64, allLuck)).toBe('spinning_elbow');
    expect(varyAttack('jab', options, 65, allLuck)).toBe('jab');
  });

  it('leaves street fighting plain', () => {
    const { sim } = duel(allLuck);
    expect(run(sim, 30, { a: strike('straight_punch') })).toMatchObject([
      { attack: { kind: 'jab' } },
    ]);
  });
});

describe('catching a kick', () => {
  /** Kicks a blocking opponent. Luck only applies to the catch, so the kick stays the same. */
  function kickIntoBlock(input: InputState, isLucky: boolean, held = BLOCK) {
    let isBlocked = false;
    const fight = duel(() => (isBlocked && isLucky ? 0 : 0.999));
    run(fight.sim, 2, { a: input }, { b: held });
    isBlocked = true;
    return { ...fight, events: run(fight.sim, 90, {}, { b: held }) };
  }

  it('throws the kicker back the way they came, and hurts only them', () => {
    const { a, b, events } = kickIntoBlock(strike('straight_kick'), true);
    expect(events).toMatchObject([
      { type: 'kick_caught', catcher: { id: 'b' }, kicker: { id: 'a' } },
      { type: 'grapple', move: 'catch_throw', attacker: { id: 'b' }, victim: { id: 'a' } },
    ]);
    expect(b.hp).toBe(BASE_MAX_HP);
    expect(a.hp).toBe(BASE_MAX_HP - GRAPPLE_MOVES.catch_throw.damage);
    expect(b.x - a.x).toBeGreaterThanOrEqual(KICK_CATCH.throwDistancePx);
    expect(a.y).toBe(STAGE.groundY);
  });

  it('knocks the kicker down, then both can fight on', () => {
    const { sim, a, b } = kickIntoBlock(strike('high_kick'), true);
    expect(a.action).toBe('knockdown');
    expect(a.isFloored).toBe(false);
    run(sim, 60);
    expect([a.action, b.action]).toEqual(['idle', 'idle']);
  });

  it('is an ordinary block without the luck', () => {
    const { b, events } = kickIntoBlock(strike('straight_kick'), false);
    expect(events).toMatchObject([{ type: 'strike', result: { blocked: true } }]);
    const chip = Math.round(ATTACK_SPECS.front_kick.damage * BLOCK_DAMAGE_TAKEN.manual);
    expect(b.hp).toBe(BASE_MAX_HP - chip);
  });

  it.each([
    ['a punch', strike('straight_punch'), BLOCK],
    ['a low kick', strike('leg_kick'), press({ blockHeld: true, crouchHeld: true })],
    ['a sweep under the block', strike('low_sweep'), BLOCK],
    ['a high kick while not blocking', strike('high_kick'), press({})],
  ])('never catches %s', (_, input, held) => {
    const { events } = kickIntoBlock(input, true, held);
    expect(events.map((event) => event.type)).toEqual(['strike']);
  });

  it('keeps the thrown kicker on the stage', () => {
    const fight = duel(allLuck);
    fight.a.x = STAGE.worldLeft + 55;
    fight.b.x = fight.a.x + 76;
    run(fight.sim, 60, { a: strike('straight_kick') }, { b: BLOCK });
    expect(fight.a.action).toBe('knockdown');
    expect(fight.a.x).toBeGreaterThanOrEqual(STAGE.worldLeft + 24);
  });
});
