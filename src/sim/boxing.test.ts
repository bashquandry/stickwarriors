import { describe, expect, it } from 'vitest';
import { SparringAI } from '../ai/SparringAI';
import { STYLES, type StrikeSlot } from '../data/styles';
import type { RightStickSector } from '../types';
import { ATTACK_SPECS } from './attackSpecs';
import { FightSim, type FightEvent } from './FightSim';
import { STEP_SEC } from './FixedStepper';
import { seededRandom } from './random';
import { addFighter, noLuck, press, run, STAGE } from './testHelpers';

const SECTORS = (Object.keys(STYLES.boxing.strikes) as StrikeSlot[]).filter(
  (slot): slot is RightStickSector => !slot.startsWith('air_'),
);
const RING = { ...STAGE, worldLeft: -400, worldRight: 400 };

function duel(gap = 60, options: { canPerfectBlock?: boolean } = {}) {
  const sim = new FightSim(RING, { random: noLuck, isBare: true });
  const a = addFighter(sim, 'a', 1, -gap / 2, { style: 'boxing', facing: 1 });
  const b = addFighter(sim, 'b', 2, gap / 2, { style: 'boxing', facing: -1, ...options });
  return { sim, a, b };
}

const hits = (events: FightEvent[]) =>
  events.flatMap((event) => (event.type === 'strike' ? [event] : []));

describe('a boxer', () => {
  it.each(SECTORS)('throws a punch that lands for %s', (sector) => {
    const { sim } = duel();
    const [hit] = hits(run(sim, 30, { a: press({ rightStickAttack: sector }) }));
    expect(ATTACK_SPECS[hit.attack.kind].limb).toBe('arm');
    expect(hit.attack.kind).not.toMatch(/elbow/);
    expect(hit.result.landed).toBe(true);
  });

  it('jabs, crosses with the kick key, and follows a jab with a cross', () => {
    const { sim } = duel();
    expect(hits(run(sim, 30, { a: press({ kickJustPressed: true }) }))[0].attack.kind).toBe('cross');
    const next = duel();
    const punch = { a: press({ punchJustPressed: true }) };
    const kinds = [...run(next.sim, 16, punch), ...run(next.sim, 30, punch)];
    expect(hits(kinds).map(({ attack }) => attack.kind)).toEqual(['jab', 'cross']);
  });

  it.each([
    ['jump', press({ jumpJustPressed: true })],
    ['jump back', press({ jumpJustPressed: true, moveX: -1 })],
    ['roll', press({ downDiagonalJustPressed: true, moveX: -1, aimY: 1 })],
    ['slide', press({ downDiagonalJustPressed: true, moveX: 1, aimY: 1 })],
  ])('slips instead of a %s, without leaving the floor or passing the opponent', (_name, input) => {
    const { sim, a, b } = duel();
    run(sim, 1, { a: input });
    expect(a.action).toBe('dodge');
    expect(a.getHurtBox()).toBeNull();
    for (let i = 0; i < 30; i++) {
      run(sim, 1);
      expect(a.isGrounded).toBe(true);
      expect(a.x).toBeLessThan(b.x);
    }
  });

  it('can slip a punch and counter', () => {
    const { sim, a, b } = duel();
    run(sim, 3, { a: press({ rightStickAttack: 'straight_kick' }) });
    const events = [
      ...run(sim, 16, { b: press({ jumpJustPressed: true }) }),
      ...run(sim, 30, { b: press({ rightStickAttack: 'straight_kick' }) }),
    ];
    expect(hits(events).map(({ attacker }) => attacker)).toEqual([b]);
    expect(a.hp).toBeLessThan(a.maxHp);
  });

  it('cannot grab', () => {
    const { sim, a, b } = duel();
    expect(sim.canGrab(a)).toBe(false);
    run(sim, 20, { a: press({ grabJustPressed: true }) });
    expect([a.action, b.action]).toEqual(['idle', 'idle']);
  });

  it.each([false, true])('blocks a liver shot like any other punch (crouching: %s)', (crouchHeld) => {
    const { sim } = duel();
    const guard = { b: press({ blockHeld: true, crouchHeld }) };
    run(sim, 30, {}, guard);
    const [hit] = hits(run(sim, 20, { a: press({ rightStickAttack: 'low_punch' }) }, guard));
    expect(hit.result.blocked).toBe(true);
  });

  it('puts the puncher off balance with a perfect block, without a takedown', () => {
    const { sim, a, b } = duel(60, { canPerfectBlock: true });
    run(sim, 1, { a: press({ rightStickAttack: 'straight_kick' }) });
    const events = run(sim, 16, {}, { b: press({ blockHeld: true }) });
    expect(events).toMatchObject([{ type: 'parried', defender: { id: 'b' }, attacker: { id: 'a' } }]);
    expect([a.action, a.stumble, a.isGrounded]).toEqual(['hitstun', 'pulled', true]);
    expect(b.hp).toBe(b.maxHp);
    const counter = hits(run(sim, 30, { b: press({ rightStickAttack: 'straight_kick' }) }));
    expect(counter[0].result).toMatchObject({ landed: true, wasOffBalance: true });
  });

  it.each([50, 76, 100])('lands the whole auto combo from %d px', (gap) => {
    const { sim, a, b } = duel(gap);
    a.storedSpecials = 1;
    const landed = hits(run(sim, 150, { a: press({ specialJustPressed: true }) }));
    expect(landed.map(({ attack }) => attack.kind)).toEqual(STYLES.boxing.autoCombo.moves);
    expect(landed.at(-1)?.attack.combo).toBe('finisher');
    expect(b.hp).toBeLessThan(b.maxHp);
  });
});

it('has no bench or crate in the ring', () => {
  const sim = new FightSim(STAGE, { random: noLuck, isBare: true });
  const a = addFighter(sim, 'a', 1, 380, { style: 'boxing', facing: 1 });
  run(sim, 120, {}, { a: press({ moveX: 1 }) });
  expect(a.x).toBeGreaterThan(800);
});

it('computer boxers fight to a knockout with every punch, and nothing else', () => {
  const used = new Set<string>();
  const seconds: number[] = [];
  let wins = 0;
  const fights = 40;
  for (let seed = 1; seed <= fights; seed++) {
    const random = seededRandom(seed);
    const sim = new FightSim(RING, { random, isBare: true });
    const fighters = [1, 2].map((team) =>
      addFighter(sim, `f${team}`, team, team === 1 ? -180 : 180, { style: 'boxing' }),
    );
    const minds = fighters.map(() => new SparringAI('ai_brawler', random));
    let steps = 0;
    for (; steps < 180 / STEP_SEC && fighters.every(({ hp }) => hp > 0); steps++) {
      const inputs = fighters.map(
        (self, i) => [self.id, minds[i].computeInput(STEP_SEC, self, fighters[1 - i])] as const,
      );
      sim.step(new Map(sim.isFrozen ? [] : inputs));
      for (const event of sim.takeEvents()) {
        used.add(event.type === 'strike' ? event.attack.kind : event.type);
      }
    }
    seconds.push(steps * STEP_SEC);
    wins += fighters[0].hp > 0 ? 1 : 0;
  }
  const punches = new Set(SECTORS.map((sector) => STYLES.boxing.strikes[sector]));
  expect([...used].sort()).toEqual([...punches].sort());
  expect(Math.max(...seconds)).toBeLessThan(120);
  expect(wins / fights).toBeGreaterThan(0.25);
  expect(wins / fights).toBeLessThan(0.75);
});
