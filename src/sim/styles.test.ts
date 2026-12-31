import { describe, expect, it } from 'vitest';
import { SparringAI } from '../ai/SparringAI';
import { BASE_MAX_HP, SPECIAL_COST } from '../data/gameDesign';
import { STYLE_IDS, STYLES, type StrikeSlot } from '../data/styles';
import type { AttackKind, FightingStyle, InputState, RightStickSector } from '../types';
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

  it('keeps the leg up for low, middle and high kicks from one spot', () => {
    const { sim, a, b } = duel('taekwondo', 76);
    const LOW = press({ rightStickAttack: 'leg_kick' });
    const kinds: string[] = [];
    for (let i = 0; i < 4; i++) {
      b.x = a.x + 70;
      for (const event of run(sim, 11, { a: LOW })) {
        kinds.push(event.type === 'strike' ? event.attack.kind : event.type);
      }
    }
    expect(kinds).toEqual(['cut_kick', 'quick_kick', 'quick_high_kick', 'cut_kick']);
    // Four in a row is the most, so the next press waits for the foot to come down
    run(sim, 6, { a: LOW });
    expect(a.currentAttack?.fromRaisedLeg).toBe(true);
    run(sim, 8);
    expect(a.currentAttack).toMatchObject({ kind: 'cut_kick', fromRaisedLeg: false });
  });

  it('holds the leg up for a moment, then puts it down', () => {
    const { sim, a } = duel('taekwondo', 400);
    run(sim, 18, { a: press({ kickJustPressed: true }) });
    expect(a.isLegRaised).toBe(true);
    run(sim, 25);
    expect(a.isLegRaised).toBe(false);
  });

  it('leads from a raised leg into a spinning kick', () => {
    const { sim, a } = duel('taekwondo', 400);
    run(sim, 6, { a: press({ kickJustPressed: true }) });
    run(sim, 6, { a: press({ rightStickAttack: 'lower_kick' }) });
    expect(a.currentAttack).toMatchObject({ kind: 'back_kick', fromRaisedLeg: true });
  });

  it('makes room with a two-handed push, even against a block', () => {
    for (const blockHeld of [false, true]) {
      const { sim, a, b } = duel('taekwondo', 56);
      const gap = b.x - a.x;
      run(sim, 40, { a: press({ rightStickAttack: 'straight_punch' }) }, { b: press({ blockHeld }) });
      expect(b.x - a.x).toBeGreaterThan(gap + 15);
      expect(b.hp).toBeGreaterThan(BASE_MAX_HP - 6);
    }
  });

  it('pulls opponents forward, off balance, so the next kick hurts more', () => {
    const kick = press({ rightStickAttack: 'lower_kick' });
    const plain = duel('taekwondo', 70);
    run(plain.sim, 30, { a: kick });
    const plainDamage = BASE_MAX_HP - plain.b.hp;

    const { sim, a, b } = duel('taekwondo', 70);
    const startX = b.x;
    run(sim, 10, { a: press({ rightStickAttack: 'hook' }) });
    expect(b.stumble).toBe('pulled');
    expect(b.x).toBeLessThan(startX);
    // Stepping back keeps the opponent at kicking distance
    expect(a.vx).toBeLessThan(0);
    const hpBefore = b.hp;
    const [hit] = run(sim, 30, { a: kick });
    expect(hit).toMatchObject({ type: 'strike', result: { wasOffBalance: true } });
    expect(hpBefore - b.hp).toBeGreaterThan(plainDamage);
    expect(b.stumble).toBeNull();
  });

  it('turns opponents away with a push to the shoulder', () => {
    const { sim, b } = duel('taekwondo', 60);
    run(sim, 10, { a: press({ rightStickAttack: 'uppercut' }) });
    expect([b.stumble, b.facing]).toEqual(['turned', 1]);
    run(sim, 40);
    expect([b.stumble, b.facing]).toEqual([null, -1]);
  });

  describe('karate', () => {
    const LUNGE = press({ rightStickAttack: 'straight_punch' });

    it('lunges in from far away, then slides back out', () => {
      const { sim, a, b } = duel('karate', 280);
      const events = run(sim, 40, { a: LUNGE });
      expect(events).toMatchObject([{ type: 'strike', attack: { kind: 'lunge_punch' } }]);
      expect(a.x).toBeGreaterThan(-60);
      expect(b.x - a.x).toBeGreaterThan(110);
      const plain = duel('street', 280);
      expect(run(plain.sim, 40, { a: LUNGE })).toEqual([]);
    });

    it('sweeps the foot, then punches down', () => {
      const { sim, a, b } = duel('karate', 70);
      run(sim, 45, { a: press({ rightStickAttack: 'leg_kick' }) });
      expect(b.isFloored).toBe(true);
      expect(a.action).toBe('idle');
      const events = run(sim, 60, { a: press({ grabJustPressed: true }) });
      expect(events).toMatchObject([{ type: 'grapple', move: 'down_punch' }]);
    });

    it('leaves them open to a punch down after a perfect block', () => {
      const sim = new FightSim(STAGE, { random: noLuck });
      const a = addFighter(sim, 'a', 1, -35, { style: 'karate', canPerfectBlock: true });
      const b = addFighter(sim, 'b', 2, 35);
      const block = { a: press({ blockHeld: true }) };
      run(sim, 75, { a: press({}), b: press({ punchJustPressed: true }) }, block);
      expect(b.isFloored).toBe(true);
      const events = run(sim, 60, { a: press({ grabJustPressed: true }) });
      expect(events).toMatchObject([{ type: 'grapple', move: 'down_punch' }]);
      expect(a.hp).toBe(BASE_MAX_HP);
    });
  });

  describe('capoeira', () => {
    const LOW = press({ rightStickAttack: 'leg_kick' });
    const HANDSTAND = press({ rightStickAttack: 'straight_kick' });
    const damages = (presses: InputState[]): number[] => {
      const { sim } = duel('capoeira', 70);
      return presses.flatMap((input) => run(sim, 20, { a: input })).flatMap((event) =>
        event.type === 'strike' ? [event.result.damageDealt] : [],
      );
    };

    it('hits harder with each different spin in a row, but not with the same one again', () => {
      const [low, handstand] = damages([LOW, HANDSTAND]);
      const [lone] = damages([HANDSTAND]);
      expect(handstand).toBeGreaterThan(lone);
      expect(new Set(damages([LOW, LOW]))).toEqual(new Set([low]));
    });

    it('loses its momentum after a pause or a hit', () => {
      const { sim, a, b } = duel('capoeira', 70);
      run(sim, 20, { a: LOW });
      run(sim, 12, { a: HANDSTAND });
      expect(a.momentum).toBe(1);
      run(sim, 70, {});
      expect(a.momentum).toBe(0);
      run(sim, 20, { a: LOW });
      run(sim, 35, { a: HANDSTAND });
      expect(a.momentum).toBe(1);
      b.x = a.x + 60;
      run(sim, 25, { b: press({ punchJustPressed: true }) });
      expect(a.momentum).toBe(0);
    });

    it('cartwheels through an attack and out the other side', () => {
      const { sim, a, b } = duel('capoeira', 80);
      const events = run(sim, 40, { a: press({ rightStickAttack: 'body_shot' }), b: press({ punchJustPressed: true }) });
      expect(events).toMatchObject([{ type: 'strike', attack: { kind: 'cartwheel' } }]);
      expect(a.hp).toBe(BASE_MAX_HP);
      expect(a.x).toBeGreaterThan(b.x + 30);
      expect(a.facing).toBe(-1);
      const next = run(sim, 25, { a: press({ rightStickAttack: 'higher_kick' }) });
      expect(next).toMatchObject([{ type: 'strike', attack: { kind: 'compass_kick' } }]);
    });
  });

  describe('kung fu', () => {
    const BOW = press({ rightStickAttack: 'straight_punch' });
    const JAB = press({ punchJustPressed: true });
    const lost = ({ hp }: { hp: number }): number => BASE_MAX_HP - hp;

    const BEAK = press({ rightStickAttack: 'elbow' });
    const CLAW = press({ rightStickAttack: 'hook' });

    it('runs every strike into a different one, and a repeated one into its second half', () => {
      const { sim, a } = duel('kung_fu', 60);
      const kinds = [BEAK, BEAK, CLAW, CLAW].flatMap((input) => run(sim, 13, { a: input })).map((event) =>
        event.type === 'strike' ? event.attack.kind : event.type,
      );
      expect(kinds).toEqual(['crane_beak', 'crane_wing', 'tiger_claw', 'windmill_fist']);
      expect(a.momentum).toBe(3);
    });

    it('sinks as it flows until a light hit cannot stop it, but a shove can', () => {
      for (const { rivalStyle, reply, isStopped } of [
        { rivalStyle: 'street', reply: JAB, isStopped: false },
        { rivalStyle: 'taekwondo', reply: press({ rightStickAttack: 'elbow' }), isStopped: true },
      ] as const) {
        const { sim, a, b } = duel('kung_fu', 300, rivalStyle);
        run(sim, 13, { a: BEAK });
        run(sim, 13, { a: BEAK });
        expect(a.isRooted).toBe(false);
        run(sim, 12, { a: CLAW });
        expect(a.isRooted).toBe(true);
        b.x = a.x + 66;
        run(sim, 2, { b: reply });
        run(sim, 20, { a: BOW });
        expect(a.hp).toBeLessThan(BASE_MAX_HP);
        expect(lost(b) > 0).toBe(!isStopped);
      }
    });

    it('keeps its flow while blocking, and loses it by waiting', () => {
      const { sim, a } = duel('kung_fu', 300);
      run(sim, 13, { a: BEAK });
      run(sim, 40, { a: CLAW });
      run(sim, 5, {}, { a: press({ blockHeld: true }) });
      expect(a.momentum).toBe(1);
      run(sim, 50);
      expect(a.momentum).toBe(0);
    });

    it('numbs the arm of anyone who punches its block', () => {
      const block = { b: press({ blockHeld: true }) };
      const { sim, a } = duel('street', 70, 'kung_fu');
      run(sim, 20, { a: JAB }, block);
      expect(a.hobbles.armHurtMs).toBeGreaterThan(0);
      const plain = duel('street', 70);
      run(plain.sim, 20, { a: JAB }, block);
      expect(plain.a.hobbles.armHurtMs).toBe(0);
    });
  });

  it('hurts more through a block with a shin kick', () => {
    const lost = (style: FightingStyle): number => {
      const { sim, b } = duel(style);
      run(sim, 20, { a: press({ rightStickAttack: 'lower_kick' }) }, { b: press({ blockHeld: true }) });
      return BASE_MAX_HP - b.hp;
    };
    expect(lost('muay_thai')).toBeGreaterThanOrEqual(lost('street') * 3);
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
    // Boxers only meet each other, so boxing.test.ts covers them
    const signature: Record<Exclude<FightingStyle, 'boxing'>, string[]> = {
      street: ['jab', 'cross', 'hook', 'uppercut', 'stomp', 'headbutt', 'gut_punch', 'suplex', 'combo'],
      karate: ['lunge_punch', 'reverse_punch', 'knife_hand', 'double_punch', 'spinning_backhand', 'snap_kick',
        'foot_sweep', 'side_kick', 'roundhouse_kick', 'down_punch', 'combo'],
      muay_thai: ['teep', 'slicing_elbow', 'chopping_elbow', 'rising_elbow', 'long_knee', 'shin_low',
        'shin_body', 'shin_high', 'clinch_knee', 'clinch_elbow', 'clinch_dump', 'combo'],
      taekwondo: ['two_hand_push', 'arm_pull', 'quick_push', 'shoulder_push', 'cut_kick', 'quick_kick',
        'quick_high_kick', 'back_kick', 'hook_kick', 'axe_kick', 'clinch_knee', 'combo'],
      capoeira: ['open_slap', 'ear_clap', 'diving_headbutt', 'cartwheel', 'crescent_kick', 'compass_kick',
        'handstand_kick', 'low_spin', 'scissor_takedown', 'combo'],
      kung_fu: ['bow_punch', 'cannon_fist', 'tiger_claw', 'crane_beak', 'tiger_palms', 'low_hammer', 'long_hammer',
        'shadow_kick', 'tiger_tail', 'crane_wing', 'windmill_fist', 'iron_broom', 'combo'],
    };
    for (const style of Object.keys(signature) as (keyof typeof signature)[]) {
      const used = new Set<string>();
      // Enough fights for a style's own ground move, which is one of three picked at random
      for (let seed = 1; seed <= 60; seed++) {
        spar([style, 'street'], seed, used);
      }
      expect(signature[style].filter((move) => !used.has(move)), style).toEqual([]);
    }
  });

  it.each([
    ['street', 'muay_thai'],
    ['street', 'taekwondo'],
    ['muay_thai', 'taekwondo'],
    ['street', 'karate'],
    ['muay_thai', 'karate'],
    ['taekwondo', 'karate'],
    ['street', 'capoeira'],
    ['muay_thai', 'capoeira'],
    ['taekwondo', 'capoeira'],
    ['karate', 'capoeira'],
    ['street', 'kung_fu'],
    ['muay_thai', 'kung_fu'],
    ['taekwondo', 'kung_fu'],
    ['karate', 'kung_fu'],
    ['capoeira', 'kung_fu'],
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

it.each([
  ['street', 'low_sweep'],
  ['muay_thai', 'shin_low'],
  ['taekwondo', 'cut_kick'],
  ['karate', 'foot_sweep'],
  ['capoeira', 'low_spin'],
  ['kung_fu', 'shadow_kick'],
] as const)('%s throws its own low kick from a duck when a controller asks for it', (style, kind) => {
  const { sim, a } = duel(style);
  const held = { a: press({ crouchHeld: true, aimY: 1 }) };
  run(sim, 10, {}, held);
  run(sim, 1, { a: press({ crouchHeld: true, aimY: 1, kickJustPressed: true, rightStickAttack: 'low_kick' }) });
  expect(a.currentAttack?.kind).toBe(kind);
});
