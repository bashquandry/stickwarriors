import { describe, expect, it } from 'vitest';
import { SparringAI } from '../ai/SparringAI';
import { BASE_MAX_HP, GRAPPLE_MOVES, SPECIAL_COST } from '../data/gameDesign';
import { STYLE_IDS, STYLES, type StrikeSlot } from '../data/styles';
import type { AttackKind, FightingStyle, RightStickSector } from '../types';
import { ATTACK_SPECS } from './attackSpecs';
import { FightSim } from './FightSim';
import { STEP_SEC } from './FixedStepper';
import { seededRandom } from './random';
import { addFighter, noLuck, press, run, STAGE } from './testHelpers';

const COMBO = press({ specialJustPressed: true });

function duel(style: FightingStyle, gap = 76, rivalStyle: FightingStyle = 'street') {
  const sim = new FightSim(STAGE, { random: noLuck });
  const a = addFighter(sim, 'a', 1, -gap / 2, { style });
  const b = addFighter(sim, 'b', 2, gap / 2, { style: rivalStyle });
  return { sim, a, b };
}

const SLOTS = Object.keys(STYLES.street.strikes) as StrikeSlot[];
const everySlot = STYLE_IDS.flatMap((style) => SLOTS.map((slot) => ({ style, slot })));

describe('styles', () => {
  it.each(everySlot)('$style attacks at the usual height from $slot', ({ style, slot }) => {
    const { aimZone } = ATTACK_SPECS[STYLES[style].strikes[slot]];
    expect(aimZone).toBe(ATTACK_SPECS[STYLES.street.strikes[slot]].aimZone);
  });

  it.each(everySlot.filter(({ slot }) => !slot.startsWith('air')))(
    '$style lands its strike from $slot',
    ({ style, slot }) => {
      const { sim, b } = duel(style, 60);
      const kind = STYLES[style].strikes[slot];
      const events = run(sim, 40, { a: press({ rightStickAttack: slot as RightStickSector }) });
      expect(events[0]).toMatchObject({ type: 'strike', attack: { kind } });
      expect(b.hp).toBeLessThan(BASE_MAX_HP);
    },
  );

  it.each(STYLE_IDS)('%s has its own attack in the air', (style) => {
    const { sim, a } = duel(style, 90);
    run(sim, 1, { a: press({ jumpJustPressed: true }) });
    run(sim, 22);
    run(sim, 2, { a: press({ kickJustPressed: true }) });
    expect(a.currentAttack?.kind).toBe(STYLES[style].strikes.air_kick);
    expect(run(sim, 40)).toMatchObject([{ type: 'strike' }]);
    expect(a.action).toBe('idle');
  });

  it('follows a push kick with a double round kick, which lands twice', () => {
    const { sim, a, b } = duel('taekwondo');
    const KICK = press({ kickJustPressed: true });
    run(sim, 15, { a: KICK });
    b.x = a.x + 70;
    const kinds = run(sim, 80, { a: KICK }).map((event) => event.type === 'strike' && event.attack.kind);
    expect(kinds).toEqual(['double_round_kick', 'double_round_kick']);
  });

  it('gives each style its own grapples', () => {
    for (const style of STYLE_IDS) {
      STYLES[style].grapples.forEach((move, i) => {
        const { sim, b } = duel(style, 60);
        const events = run(sim, 80, { a: press({ grappleTaps: i + 1 }) });
        expect(events.at(-1)).toMatchObject({ type: 'grapple', move, isLastHit: true });
        expect(b.hp).toBe(BASE_MAX_HP - GRAPPLE_MOVES[move].damage * events.length);
        expect(b.y).toBeLessThanOrEqual(STAGE.groundY);
      });
    }
  });

  it('makes Muay Thai slower on its feet, with a longer limp', () => {
    const walked = STYLE_IDS.map((style) => {
      const { sim, a } = duel(style, 800);
      run(sim, 30, {}, { a: press({ moveX: 1 }) });
      return a.x + 400;
    });
    expect(walked[1]).toBeLessThan(walked[0]);
    expect(walked[2]).toBeGreaterThan(walked[0]);

    const { sim, b } = duel('muay_thai');
    run(sim, 10, { a: press({ rightStickAttack: 'leg_kick' }) });
    expect(b.hobbles.limpMs).toBeGreaterThan(6000);
  });
});

describe('auto combos', () => {
  /** What the opponent should be hit with, counting each hit of a move that lands several. */
  const hitsOf = (style: FightingStyle): AttackKind[] =>
    STYLES[style].autoCombo.moves.flatMap((kind) =>
      Array<AttackKind>(1 + (ATTACK_SPECS[kind].laterHitsAtMs?.length ?? 0)).fill(kind),
    );

  it.each(STYLE_IDS.flatMap((style) => [50, 76, 105].map((gap) => ({ style, gap }))))(
    '$style plays every move and ends in a knockdown, from $gap pixels away',
    ({ style, gap }) => {
      const { sim, a, b } = duel(style, gap);
      a.addCombatPoints(SPECIAL_COST);
      const events = run(sim, 1, { a: COMBO });
      for (let i = 0; i < 120 && b.action !== 'knockdown'; i++) {
        events.push(...run(sim, 1));
      }
      const hits = events.map((event) => (event.type === 'strike' ? event.attack : null));
      expect(hits.map((hit) => hit?.kind)).toEqual(hitsOf(style));
      expect(hits.map((hit) => hit?.combo)).toEqual(
        hits.map((_, i) => (i === hits.length - 1 ? 'finisher' : 'hit')),
      );
      expect(b.action).toBe('knockdown');
      expect(BASE_MAX_HP - b.hp).toBeGreaterThanOrEqual(28);
      expect(BASE_MAX_HP - b.hp).toBeLessThanOrEqual(42);
      expect(a.combatPoints).toBe(0);
      expect(run(sim, 60)).toEqual([]);
      expect(a.action).toBe('idle');
    },
  );

  it.each(STYLE_IDS)('%s stops and stays open when the first hit is blocked', (style) => {
    const { sim, a, b } = duel(style);
    a.storedSpecials = 1;
    const held = { b: press({ blockHeld: true }) };
    expect(run(sim, 30, { a: COMBO }, held)).toHaveLength(1);
    expect(a.storedSpecials).toBe(0);
    expect(a.action).toBe('special');
    expect(a.canBeGrabbed()).toBe(true);
    expect(run(sim, 60, {}, held)).toEqual([]);
    expect([a.action, b.action]).toEqual(['idle', 'block']);
  });

  it('stops when it hits nothing', () => {
    const { sim, a } = duel('street', 400);
    a.storedSpecials = 1;
    expect(run(sim, 60, { a: COMBO })).toEqual([]);
    expect(a.action).toBe('idle');
  });

  it("needs points or a stored charge, and can't be cut short once it's rolling", () => {
    const { sim, a, b } = duel('street');
    run(sim, 2, { a: COMBO });
    expect(a.action).toBe('idle');

    a.storedSpecials = 1;
    const c = addFighter(sim, 'c', 2, a.x - 200);
    const hitters: string[] = [];
    const watch = (steps: number, first = {}): void => {
      for (const event of run(sim, steps, first)) {
        hitters.push(event.type === 'strike' ? event.attacker.id : event.type);
      }
    };
    watch(1, { a: COMBO });
    while (!a.autoCombo?.isRolling) {
      watch(1);
    }
    c.x = a.x - 50;
    watch(80, { c: press({ punchJustPressed: true }) });
    expect(hitters).toContain('c');
    expect(hitters.filter((id) => id === 'a')).toHaveLength(4);
    expect(b.hp).toBeLessThan(BASE_MAX_HP - 28);
  });
});

/** Plays one AI fight to a knockout and says which style won, and what it used. */
function spar(styles: readonly [FightingStyle, FightingStyle], seed: number, used?: Set<string>): 0 | 1 {
  const random = seededRandom(seed);
  const sim = new FightSim(STAGE, { random });
  const fighters = styles.map((style, i) =>
    addFighter(sim, `f${i}`, i, i === 0 ? -150 : 150, { style }),
  );
  fighters[0].storedSpecials = used ? 2 : 0;
  const minds = fighters.map(() => new SparringAI('ai_brawler', random));
  for (let step = 0; step < 180 / STEP_SEC && fighters.every(({ hp }) => hp > 0); step++) {
    const inputs = sim.isFrozen
      ? []
      : fighters.map(
          (self, i) => [self.id, minds[i].computeInput(STEP_SEC, self, fighters[1 - i])] as const,
        );
    sim.step(new Map(inputs));
    for (const event of sim.takeEvents()) {
      if (event.type === 'strike' && event.attacker === fighters[0]) {
        used?.add(event.attack.combo ? 'combo' : event.attack.kind);
      } else if (event.type === 'grapple' && event.attacker === fighters[0]) {
        used?.add(event.move);
      }
    }
  }
  return fighters[0].hp > fighters[1].hp ? 0 : 1;
}

describe('computer opponents', () => {
  it('use what makes their style different', () => {
    const signature: Record<FightingStyle, string[]> = {
      street: ['jab', 'cross', 'hook', 'uppercut', 'stomp', 'headbutt', 'combo'],
      muay_thai: ['teep', 'elbow', 'rising_elbow', 'leg_kick', 'knee', 'triple_knee', 'combo'],
      taekwondo: ['front_kick', 'double_round_kick', 'side_kick', 'axe_kick', 'roundhouse_kick',
        'cut_kick', 'shove', 'combo'],
    };
    for (const style of STYLE_IDS) {
      const used = new Set<string>();
      for (let seed = 1; seed <= 12; seed++) {
        spar([style, 'street'], seed, used);
      }
      expect([...used]).toEqual(expect.arrayContaining(signature[style]));
    }
  });

  it.each([
    ['street', 'muay_thai'],
    ['street', 'taekwondo'],
    ['muay_thai', 'taekwondo'],
  ] as const)('%s and %s are close to an even match', (a, b) => {
    const fights = 120;
    let wins = 0;
    for (let seed = 0; seed < fights; seed++) {
      // Swapping sides evens out any advantage from starting on one
      const isSwapped = seed % 2 === 1;
      const winner = spar(isSwapped ? [b, a] : [a, b], seed + 100);
      wins += (winner === 0) !== isSwapped ? 1 : 0;
    }
    expect(wins / fights).toBeGreaterThan(0.35);
    expect(wins / fights).toBeLessThan(0.65);
  });
});
