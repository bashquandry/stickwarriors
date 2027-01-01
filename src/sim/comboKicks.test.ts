import { describe, expect, it } from 'vitest';
import { SparringAI } from '../ai/SparringAI';
import { STYLE_IDS, STYLES } from '../data/styles';
import type { FightingStyle, RightStickSector } from '../types';
import { ATTACK_SPECS } from './attackSpecs';
import { FightSim } from './FightSim';
import { STEP_SEC } from './FixedStepper';
import { seededRandom } from './random';
import { addFighter, noLuck, press, run, STAGE } from './testHelpers';

function duel(style: FightingStyle, gap = 60) {
  const sim = new FightSim(STAGE, { random: noLuck });
  const a = addFighter(sim, 'a', 1, -gap / 2, { style });
  const b = addFighter(sim, 'b', 2, gap / 2);
  return { sim, a, b };
}

/** Presses one spot, then another as soon as the first strike is out, and returns what followed. */
function pressBoth(style: FightingStyle, first: RightStickSector, second: RightStickSector, wait = 8) {
  const { sim, a } = duel(style, 400);
  run(sim, wait, { a: press({ rightStickAttack: first }) });
  const kind = a.currentAttack?.kind;
  run(sim, 1, { a: press({ rightStickAttack: second }) });
  for (let i = 0; i < 60 && a.currentAttack?.kind === kind; i++) {
    run(sim, 1);
  }
  run(sim, 2);
  return a.currentAttack?.kind;
}

const HEIGHTS = [
  ['high', ['uppercut', 'hook'], ['high_kick', 'higher_kick']],
  ['mid', ['elbow', 'straight_punch'], ['straight_kick', 'lower_kick']],
  ['low', ['body_shot', 'low_punch'], ['leg_kick', 'stomp']],
] as const;
const PAIRS = STYLE_IDS.flatMap((style) =>
  HEIGHTS.flatMap(([height, hits, kicks]) =>
    hits.flatMap((hit) => kicks.map((kick) => ({ style, height, hit, kick }))),
  ),
);

describe('a hit, then a kick at the same height', () => {
  it.each(PAIRS)('$style: $hit then $kick', ({ style, height, hit, kick }) => {
    expect(pressBoth(style, hit, kick)).toBe(STYLES[style].comboKicks?.[height]);
  });

  it.each(STYLE_IDS)('%s attacks at the height that was pressed, and lands', (style) => {
    for (const [height, , [kick]] of HEIGHTS) {
      const kind = STYLES[style].comboKicks![height];
      expect(ATTACK_SPECS[kind].aimZone).toBe(height);
      const { sim, a, b } = duel(style, 90);
      const hit = height === 'high' ? 'hook' : height === 'mid' ? 'elbow' : 'body_shot';
      run(sim, 8, { a: press({ rightStickAttack: hit }) });
      run(sim, 1, { a: press({ rightStickAttack: kick }) });
      for (let i = 0; i < 40 && a.currentAttack?.kind !== kind; i++) run(sim, 1);
      b.reset(a.x + 76 * a.facing, a.facing === 1 ? -1 : 1);
      expect(run(sim, 30)[0]).toMatchObject({ type: 'strike', attack: { kind }, result: { landed: true } });
    }
  });

  it('leaves the usual kick at any other height, after a pause, or without a hit first', () => {
    expect(pressBoth('street', 'straight_punch', 'leg_kick')).toBe('leg_kick');
    expect(pressBoth('street', 'hook', 'straight_kick')).toBe('front_kick');
    expect(pressBoth('street', 'straight_kick', 'lower_kick')).toBe('lower_kick');
    expect(pressBoth('street', 'straight_punch', 'straight_kick', 45)).toBe('front_kick');
  });
});

describe('slipping', () => {
  const SLIP = press({ dodgeJustPressed: true });
  const moved = (style: FightingStyle) => {
    const { sim, a } = duel(style, 300);
    const from = a.x;
    run(sim, 20, { a: SLIP });
    return Math.abs(a.x - from);
  };

  it('stays close, where other styles step away', () => {
    for (const style of STYLE_IDS) {
      expect(moved(style) < 60).toBe(STYLES[style].slips === true);
    }
  });

  it.each([...STYLE_IDS, 'boxing'] as const)('%s dodges by pulling back while blocking', (style) => {
    const { sim, a } = duel(style, 90);
    run(sim, 10, {}, { a: press({ blockHeld: true }) });
    expect(a.action).toBe('block');
    run(sim, 2, {}, { a: press({ blockHeld: true, moveX: -1 }) });
    expect([a.action, a.dodgeDir]).toEqual(['dodge', -1]);
    // Holding it there is one dodge, and then a block again
    run(sim, 40, {}, { a: press({ blockHeld: true, moveX: -1 }) });
    expect(a.action).toBe('block');
  });

  it('only blocks when already backing away, or pushing forward', () => {
    const { sim, a } = duel('street', 200);
    run(sim, 10, {}, { a: press({ moveX: -1 }) });
    run(sim, 10, {}, { a: press({ moveX: -1, blockHeld: true }) });
    expect(a.action).toBe('block');
    run(sim, 10, {}, { a: press({ moveX: 1, blockHeld: true }) });
    expect(a.action).toBe('block');
  });

  it('remembers a pull made while a blocked hit has them pinned', () => {
    const { sim, a } = duel('street', 60);
    const guard = { a: press({ blockHeld: true }) };
    run(sim, 20, {}, guard);
    const events = run(sim, 9, { b: press({ rightStickAttack: 'straight_kick' }) }, guard);
    expect(events[0]).toMatchObject({ type: 'strike', result: { blocked: true } });
    const seen = new Set<string>();
    for (let i = 0; i < 30; i++) {
      run(sim, 1, {}, { a: press({ blockHeld: true, moveX: -1 }) });
      seen.add(a.action);
    }
    expect(seen).toContain('dodge');
  });

  it.each(STYLE_IDS.filter((style) => STYLES[style].slips))('%s slips a punch and hits back', (style) => {
    const { sim, a, b } = duel(style, 60);
    run(sim, 3, { b: press({ punchJustPressed: true }) });
    run(sim, 16, { a: SLIP });
    expect(a.hp).toBe(a.maxHp);
    run(sim, 30, { a: press({ rightStickAttack: 'straight_kick' }) });
    expect(b.hp).toBeLessThan(b.maxHp);
  });
});

it.each(STYLE_IDS)('computer opponents use combination kicks and %s dodges', (style) => {
  const used = new Set<string>();
  for (let seed = 1; seed <= 25; seed++) {
    const random = seededRandom(seed);
    const sim = new FightSim(STAGE, { random });
    const fighters = [1, 2].map((team) =>
      addFighter(sim, `f${team}`, team, team === 1 ? -150 : 150, { style }),
    );
    const minds = fighters.map(() => new SparringAI('ai_brawler', random));
    for (let i = 0; i < 60 / STEP_SEC && fighters.every(({ hp }) => hp > 0); i++) {
      const inputs = fighters.map(
        (self, n) => [self.id, minds[n].computeInput(STEP_SEC, self, fighters[1 - n])] as const,
      );
      sim.step(new Map(sim.isFrozen ? [] : inputs));
      for (const fighter of fighters) {
        used.add(fighter.currentAttack?.kind ?? fighter.action);
      }
      sim.takeEvents();
    }
  }
  expect(used).toContain('dodge');
  expect(Object.values(STYLES[style].comboKicks!).some((kind) => used.has(kind))).toBe(true);
});
