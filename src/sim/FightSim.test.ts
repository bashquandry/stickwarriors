import { describe, expect, it } from 'vitest';
import { SparringAI } from '../ai/SparringAI';
import { BASE_MAX_HP, GRAPPLE_MOVES, PERFECT_BLOCK } from '../data/gameDesign';
import type { InputState } from '../types';
import { FightSim, MAX_SEPARATION } from './FightSim';
import { STEP_SEC } from './FixedStepper';
import { CRATE_X } from './Obstacles';
import { seededRandom } from './random';
import { addFighter, noLuck, press, run, STAGE } from './testHelpers';

const PUNCH = press({ punchJustPressed: true });
const BLOCK = press({ blockHeld: true });

/** Two opponents close enough to hit and grab each other. */
function duel(options: { canPerfectBlock?: boolean } = {}) {
  const sim = new FightSim(STAGE, { random: noLuck });
  const a = addFighter(sim, 'a', 1, -30);
  const b = addFighter(sim, 'b', 2, 30, options);
  return { sim, a, b };
}

describe('independence from drawing', () => {
  it('imports nothing from Phaser or the drawing code', () => {
    const sources = import.meta.glob<string>(
      ['./*.ts', '!./*.test.ts', '../data/*.ts', '../progression/CombatPoints.ts', '../ai/*.ts'],
      { query: '?raw', import: 'default', eager: true },
    );
    expect(Object.keys(sources)).toContain('./FightSim.ts');
    for (const [file, source] of Object.entries(sources)) {
      const imports = [...source.matchAll(/from '([^']+)'/g)].map((match) => match[1]);
      const drawing = imports.filter((path) =>
        /phaser|rendering|entities|world|scenes|camera/.test(path),
      );
      expect(drawing, file).toEqual([]);
    }
  });
});

describe('strikes', () => {
  it('a jab does its damage once, pushes back and pauses the fight briefly', () => {
    const { sim, a, b } = duel();
    const events = run(sim, 30, { a: PUNCH });
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({ type: 'strike', heavy: false, result: { damageDealt: 6 } });
    expect(b.hp).toBe(BASE_MAX_HP - 6);
    expect(b.x).toBeGreaterThan(31);
    expect(a.combatPoints).toBe(6);
  });

  it('freezes everyone during hitstop', () => {
    const { sim, a, b } = duel();
    while (!sim.isFrozen) {
      run(sim, 1, a.action === 'attack' ? {} : { a: PUNCH });
    }
    const before = [a.x, b.x, b.stateTimerMs];
    run(sim, 1);
    expect([a.x, b.x, b.stateTimerMs]).toEqual(before);
  });

  it('remembers a punch pressed during a punch, and chains a jab into a cross', () => {
    const { sim } = duel();
    const events = [...run(sim, 5, { a: PUNCH }), ...run(sim, 40, { a: PUNCH })];
    expect(events.map((e) => e.type === 'strike' && e.attack.kind)).toEqual(['jab', 'cross']);
  });

  it('misses a dodging opponent', () => {
    const { sim, b } = duel();
    run(sim, 2, { a: PUNCH });
    run(sim, 10, { b: press({ dodgeJustPressed: true }) });
    expect(b.hp).toBe(BASE_MAX_HP);
  });

  it('knocks out at zero health', () => {
    const { sim, b } = duel();
    b.hp = 5;
    run(sim, 20, { a: PUNCH });
    expect(b.hp).toBe(0);
    expect(b.action).toBe('ko');
    expect(b.getHurtBox()).toBeNull();
  });

  it('stuns when the stun meter fills', () => {
    const { sim, b } = duel();
    b.stunMeter = 95;
    const events = run(sim, 20, { a: PUNCH });
    expect(events[0]).toMatchObject({ result: { stunned: true } });
    expect(b.action).toBe('stunned');
  });
});

describe('blocking', () => {
  it('a held block lets through a tenth of the damage', () => {
    const { sim, b } = duel({ canPerfectBlock: true });
    run(sim, 20, {}, { b: BLOCK });
    const events = run(sim, 20, { a: PUNCH }, { b: BLOCK });
    expect(events[0]).toMatchObject({ result: { blocked: true, damageDealt: 1 } });
    expect(b.hp).toBe(BASE_MAX_HP - 1);
  });

  it('a block raised just before the hit takes no damage and staggers the attacker', () => {
    const { sim, a, b } = duel({ canPerfectBlock: true });
    run(sim, 1, { a: PUNCH });
    const events = run(sim, 8, {}, { b: BLOCK });
    expect(events[0]).toMatchObject({ result: { perfectBlock: true } });
    expect(b.hp).toBe(BASE_MAX_HP);
    expect(b.combatPoints).toBe(PERFECT_BLOCK.combatPoints);
    expect(a.action).toBe('hitstun');
  });

  it('a standing block does not stop a low sweep', () => {
    const { sim, b } = duel();
    run(sim, 2, {}, { b: BLOCK });
    run(sim, 20, { a: press({ kickJustPressed: true, crouchHeld: true }) }, { b: BLOCK });
    expect(b.action).toBe('knockdown');
    expect(b.hobbles.limpMs).toBeGreaterThan(0);
  });
});

describe('grapples', () => {
  it.each([
    [1, 'headbutt'],
    [2, 'knee'],
    [3, 'flip'],
  ] as const)('%i taps land a %s', (grappleTaps, move) => {
    const { sim, b } = duel();
    expect(sim.canGrab(sim.fighters[0])).toBe(true);
    const events = run(sim, 70, { a: press({ grappleTaps }) });
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({ type: 'grapple', move });
    expect(b.hp).toBe(BASE_MAX_HP - GRAPPLE_MOVES[move].damage);
  });

  it('beats a block', () => {
    const { sim, b } = duel();
    run(sim, 40, { a: press({ grappleTaps: 1 }) }, { b: BLOCK });
    expect(b.hp).toBe(BASE_MAX_HP - GRAPPLE_MOVES.headbutt.damage);
  });
});

describe('gun', () => {
  function armedFight() {
    const sim = new FightSim(STAGE, { random: noLuck });
    const a = addFighter(sim, 'a', 1, -100, { combatPath: 'cyber' });
    const b = addFighter(sim, 'b', 2, 100);
    a.tryPickupWeapon('cyber_gun');
    return { sim, a, b };
  }
  const FIRE = press({ fireJustPressed: true });
  const SWAP = press({ swapWeaponJustPressed: true });

  it('fires one shot per press until it is empty', () => {
    const { sim, a, b } = armedFight();
    const shots = [];
    for (let i = 0; i < 3; i++) {
      b.x = 100;
      shots.push(...run(sim, 90, { a: FIRE }));
    }
    expect(shots.filter((event) => event.type === 'strike')).toHaveLength(2);
    expect(shots[0]).toMatchObject({ attack: { kind: 'cyber_shot' } });
    expect(a.armedCyberShots).toBe(0);
    expect(a.hasGunOut).toBe(false);
  });

  it('keeps its shots while put away', () => {
    const { sim, a } = armedFight();
    run(sim, 1, { a: SWAP });
    expect(a.hasGunOut).toBe(false);
    run(sim, 60, { a: FIRE });
    expect(a.armedCyberShots).toBe(2);
    run(sim, 1, { a: SWAP });
    run(sim, 60, { a: FIRE });
    expect(a.armedCyberShots).toBe(1);
  });

  it('swaps during hitstop', () => {
    const { sim, a } = armedFight();
    sim.freeze(0.1);
    run(sim, 1, { a: SWAP });
    expect(a.hasGunOut).toBe(false);
  });

  it('is not used up by a special', () => {
    const { sim, a } = armedFight();
    a.storedSpecials = 1;
    run(sim, 5, { a: press({ specialJustPressed: true }) });
    expect(a.currentAttack?.kind).toBe('special_rush');
    expect(a.armedCyberShots).toBe(2);
  });
});

describe('stage', () => {
  it('blocks the way with the crate until it breaks and drops an item', () => {
    const sim = new FightSim(STAGE, { random: noLuck });
    const a = addFighter(sim, 'a', 1, CRATE_X - 120, { facing: 1 });
    run(sim, 60, {}, { a: press({ moveX: 1 }) });
    expect(a.x).toBeLessThan(CRATE_X - 37);

    const hits = [];
    for (let i = 0; i < 8 && sim.obstacles.crateHp > 0; i++) {
      hits.push(...run(sim, 40, { a: PUNCH }));
    }
    expect(sim.obstacles.crateHp).toBe(0);
    expect(hits.at(-1)).toMatchObject({ type: 'crate', hit: { drop: { kind: 'special_charge' } } });

    const events = run(sim, 40, {}, { a: press({ moveX: 1 }) });
    expect(events[0]).toMatchObject({ type: 'pickup', usable: true });
    expect(a.storedSpecials).toBe(1);
  });

  it('keeps fighters close enough for the camera', () => {
    const sim = new FightSim(STAGE);
    const xs = [-520, -400, 0, 400, 520];
    xs.forEach((x, i) => addFighter(sim, `f${i}`, i, x));
    const held = Object.fromEntries(
      xs.map((x, i) => [`f${i}`, press({ moveX: Math.sign(x), jumpJustPressed: i % 2 === 0 })]),
    );
    for (let i = 0; i < 200; i++) {
      run(sim, 1, {}, held);
      const now = sim.fighters.map((fighter) => fighter.x);
      expect(Math.max(...now) - Math.min(...now)).toBeLessThanOrEqual(MAX_SEPARATION + 1e-6);
    }
  });
});

describe('more than two fighters', () => {
  it('a strike hits the closest opponent, and never a teammate', () => {
    const sim = new FightSim(STAGE, { random: noLuck });
    addFighter(sim, 'a', 1, 0, { facing: 1 });
    const friend = addFighter(sim, 'friend', 1, 40);
    const far = addFighter(sim, 'far', 2, 84);
    const near = addFighter(sim, 'near', 2, 45);
    const events = run(sim, 8, { a: PUNCH });
    expect(events).toHaveLength(1);
    expect(near.hp).toBeLessThan(BASE_MAX_HP);
    expect(far.hp).toBe(BASE_MAX_HP);
    expect(friend.hp).toBe(BASE_MAX_HP);
  });

  it('faces the closest opponent who is still standing', () => {
    const sim = new FightSim(STAGE, { random: noLuck });
    const a = addFighter(sim, 'a', 1, 0);
    const left = addFighter(sim, 'left', 2, -100);
    addFighter(sim, 'right', 2, 200);
    run(sim, 2);
    expect(a.facing).toBe(-1);
    left.hp = 0;
    run(sim, 2);
    expect(a.facing).toBe(1);
  });

  it('lets two pairs grapple at the same time', () => {
    const sim = new FightSim(STAGE, { random: noLuck });
    addFighter(sim, 'a', 1, -300);
    addFighter(sim, 'b', 2, -240);
    addFighter(sim, 'c', 1, 200);
    addFighter(sim, 'd', 2, 260);
    const events = run(sim, 60, {
      a: press({ grappleTaps: 1 }),
      d: press({ grappleTaps: 2 }),
    });
    expect(events.map((e) => e.type === 'grapple' && [e.attacker.id, e.victim.id, e.move])).toEqual(
      expect.arrayContaining([
        ['a', 'b', 'headbutt'],
        ['d', 'c', 'knee'],
      ]),
    );
  });

  it('a hit from someone else breaks a grapple', () => {
    const sim = new FightSim(STAGE, { random: noLuck });
    const a = addFighter(sim, 'a', 1, 0);
    const b = addFighter(sim, 'b', 2, 60);
    addFighter(sim, 'c', 2, -60);
    const events = run(sim, 20, { a: press({ grappleTaps: 1 }), c: PUNCH });
    expect(events.map((e) => e.type)).toEqual(['strike']);
    expect(a.hp).toBeLessThan(BASE_MAX_HP);
    expect(b.hp).toBe(BASE_MAX_HP);
    expect(b.action).toBe('idle');
  });

  it('frees the other fighter when someone leaves mid-grapple', () => {
    const { sim, a, b } = duel();
    run(sim, 3, { a: press({ grappleTaps: 1 }) });
    expect(b.action).toBe('grabbed');
    sim.removeFighter(a);
    expect(b.action).toBe('idle');
    expect(sim.fighters).toEqual([b]);
  });
});

/** Six AI fighters in three teams, for 30 seconds. Returns every position and health value. */
function brawl(seed: number): number[] {
  const random = seededRandom(seed);
  const sim = new FightSim(STAGE, { random });
  const minds = new Map(
    [-400, -240, -80, 80, 240, 400].map((x, i) => [
      addFighter(sim, `f${i}`, i % 3, x),
      new SparringAI('ai_brawler', random),
    ]),
  );
  const trace: number[] = [];
  for (let step = 0; step < 30 / STEP_SEC; step++) {
    const inputs = new Map<string, InputState>();
    for (const [fighter, mind] of minds) {
      const opponent = sim.nearestOpponent(fighter);
      if (opponent && !sim.isFrozen) {
        inputs.set(fighter.id, mind.computeInput(STEP_SEC, fighter, opponent));
      }
    }
    sim.step(inputs);
    sim.takeEvents();
    trace.push(...sim.fighters.flatMap(({ x, y, hp }) => [x, y, hp]));
  }
  return trace;
}

describe('fairness', () => {
  it('lands both strikes when two fighters hit each other on the same step', () => {
    const { sim, a, b } = duel();
    const events = run(sim, 30, { a: PUNCH, b: PUNCH });
    expect(events.map((event) => event.type)).toEqual(['strike', 'strike']);
    expect(a.hp).toBeLessThan(BASE_MAX_HP);
    expect(a.hp).toBe(b.hp);
    expect(a.combatPoints).toBe(b.combatPoints);
    expect(a.comboCount).toBe(b.comboCount);
    expect(a.x).toBeCloseTo(-b.x);
  });

  it('knocks both out when both final strikes land at once', () => {
    const { sim, a, b } = duel();
    a.hp = 1;
    b.hp = 1;
    run(sim, 30, { a: PUNCH, b: PUNCH });
    expect([a.action, b.action]).toEqual(['ko', 'ko']);
  });

  it('gives each fighter an equal share of grabs made on the same step', () => {
    const winners = [0, 1].map((waitSteps) => {
      const { sim, a } = duel();
      run(sim, waitSteps);
      const grab = press({ grappleTaps: 1 });
      run(sim, 2, { a: grab, b: grab });
      return a.action;
    });
    expect(winners.sort()).toEqual(['grabbed', 'grapple']);
  });

  it('does not depend on who joined the fight first', () => {
    const fight = (first: string, second: string): number[] => {
      const sim = new FightSim(STAGE, { random: noLuck });
      const side: Record<string, number> = { left: -120, right: 120 };
      for (const id of [first, second]) {
        addFighter(sim, id, side[id], side[id]);
      }
      const trace: number[] = [];
      for (let i = 0; i < 40; i++) {
        const isKick = i % 3 === 0;
        run(sim, 25, {
          left: press({ moveX: 1, punchJustPressed: !isKick, kickJustPressed: isKick }),
          right: press({ moveX: -1, punchJustPressed: isKick, kickJustPressed: !isKick }),
        }, { left: press({ moveX: 1 }), right: press({ moveX: -1 }) });
        for (const id of ['left', 'right']) {
          const { x, y, hp, combatPoints } = sim.fighters.find((f) => f.id === id)!;
          trace.push(x, y, hp, combatPoints);
        }
      }
      return trace;
    };
    const trace = fight('left', 'right');
    expect(trace.at(-2)).toBeLessThan(BASE_MAX_HP);
    expect(fight('right', 'left')).toEqual(trace);
  });
});

describe('repeatability', () => {
  it('gives the same six-fighter brawl from the same seed, and a different one otherwise', () => {
    const first = brawl(7);
    expect(first.every(Number.isFinite)).toBe(true);
    expect(first.at(-1)).toBeLessThan(BASE_MAX_HP);
    expect(brawl(7)).toEqual(first);
    expect(brawl(8)).not.toEqual(first);
  });
});
