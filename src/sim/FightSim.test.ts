import { describe, expect, it } from 'vitest';
import { SparringAI } from '../ai/SparringAI';
import { BASE_MAX_HP, GRAPPLE_MOVES, GUARD, PERFECT_BLOCK } from '../data/gameDesign';
import { guardPoseFor } from '../data/guards';
import { STYLE_IDS } from '../data/styles';
import type { RightStickSector } from '../types';
import type { InputState } from '../types';
import type { Fighter } from './Fighter';
import { FightSim, MAX_SEPARATION } from './FightSim';
import { STEP_SEC } from './FixedStepper';
import { PLACE_PROPS } from '../data/places';
import { seededRandom } from './random';
import { addFighter, noLuck, press, run, STAGE } from './testHelpers';

const PUNCH = press({ punchJustPressed: true });
const BLOCK = press({ blockHeld: true });
const GRAB = press({ grabJustPressed: true });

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

  it.each([
    ['a punch', 'straight_punch', 'arm_drag'],
    ['an elbow', 'elbow', 'arm_drag'],
    ['a high kick', 'high_kick', 'catch_throw'],
    ['a low kick', 'leg_kick', 'catch_throw'],
    ['a sweep', 'low_sweep', 'catch_throw'],
  ] as const)('pressed as %s is thrown, takes the attacker down', (_, rightStickAttack, move) => {
    const { sim, a, b } = duel({ canPerfectBlock: true });
    run(sim, 1, { a: press({ rightStickAttack }) });
    const events = run(sim, 60, {}, { b: BLOCK });
    expect(events).toMatchObject([
      { type: 'caught', catcher: { id: 'b' }, target: { id: 'a' } },
      { type: 'grapple', move, attacker: { id: 'b' }, victim: { id: 'a' } },
    ]);
    expect(b.hp).toBe(BASE_MAX_HP);
    expect(a.hp).toBe(BASE_MAX_HP - GRAPPLE_MOVES[move].damage);
    expect(b.combatPoints).toBe(PERFECT_BLOCK.combatPoints + GRAPPLE_MOVES[move].combatPoints);
    run(sim, 90);
    expect([a.action, b.action, a.y]).toEqual(['idle', 'idle', STAGE.groundY]);
  });

  it('takes down an air attack', () => {
    const { sim, a, b } = duel({ canPerfectBlock: true });
    b.x = 60;
    run(sim, 20, { a: press({ jumpJustPressed: true }) });
    run(sim, 1, { a: press({ kickJustPressed: true }) });
    const events = run(sim, 80, {}, { b: BLOCK });
    expect(events).toMatchObject([{ type: 'caught' }, { type: 'grapple', move: 'catch_throw' }]);
    run(sim, 90);
    expect([a.action, a.y]).toEqual(['idle', STAGE.groundY]);
  });

  it('is only a block when it was already up, or for computer opponents', () => {
    const early = duel({ canPerfectBlock: true });
    run(early.sim, 20, {}, { b: BLOCK });
    expect(run(early.sim, 30, { a: PUNCH }, { b: BLOCK })).toMatchObject([
      { type: 'strike', result: { blocked: true } },
    ]);
    const computer = duel();
    run(computer.sim, 1, { a: PUNCH });
    expect(run(computer.sim, 30, {}, { b: BLOCK })).toMatchObject([
      { type: 'strike', result: { blocked: true } },
    ]);
  });

  it('does not reward tapping block over and over', () => {
    const { sim } = duel({ canPerfectBlock: true });
    run(sim, 2, {}, { b: BLOCK });
    run(sim, 2);
    run(sim, 1, { a: PUNCH });
    expect(run(sim, 20, {}, { b: BLOCK })[0]).toMatchObject({ type: 'strike', result: { blocked: true } });
  });

  const sectors: RightStickSector[] = [
    'uppercut', 'hook', 'elbow', 'straight_punch', 'body_shot', 'low_punch', 'high_kick',
    'higher_kick', 'straight_kick', 'lower_kick', 'leg_kick', 'low_sweep', 'stomp',
  ];
  it.each(STYLE_IDS)('stops every %s strike, standing or crouching', (style) => {
    for (const rightStickAttack of sectors) {
      for (const crouchHeld of [false, true]) {
        const sim = new FightSim(STAGE, { random: noLuck });
        addFighter(sim, 'a', 1, -30, { style });
        const b = addFighter(sim, 'b', 2, 30);
        const held = { b: press({ blockHeld: true, crouchHeld }) };
        run(sim, 20, {}, held);
        const events = run(sim, 60, { a: press({ rightStickAttack }) }, held);
        const label = `${rightStickAttack}, ${crouchHeld ? 'crouching' : 'standing'}`;
        expect(b.action, label).toBe('block');
        expect(b.hobbles.limpMs + b.hobbles.armHurtMs, label).toBe(0);
        for (const event of events) {
          expect(event, label).toMatchObject({ type: 'strike', result: { blocked: true } });
        }
        // High strikes can go over a crouching block
        expect(events.length > 0 || crouchHeld, label).toBe(true);
      }
    }
  });

  it.each(['kick_low', 'kick_mid', 'kick_high'])('stops air attacks (%s)', (spot) => {
    const { sim, b } = duel();
    b.x = 60;
    run(sim, 20, { a: press({ jumpJustPressed: true }) }, { b: BLOCK });
    const aimY = { kick_low: 1, kick_mid: 0, kick_high: -1 }[spot];
    const events = run(sim, 80, { a: press({ kickJustPressed: true, aimY }) }, { b: BLOCK });
    expect(events).toMatchObject([{ type: 'strike', result: { blocked: true } }]);
  });

  /** Lands front kicks on a held block until something gives. */
  function wearDown() {
    const fight = duel();
    const damage: number[] = [];
    for (let i = 0; i < 20; i++) {
      fight.a.x = fight.b.x - 60;
      const events = run(fight.sim, 45, { a: press({ kickJustPressed: true }) }, { b: BLOCK });
      for (const event of events) {
        if (event.type === 'strike') {
          damage.push(event.result.damageDealt);
          if (event.result.guardBroken) {
            return { ...fight, damage };
          }
        }
      }
    }
    throw new Error('The guard never broke');
  }

  it('lets more through as the guard weakens, then breaks', () => {
    const { damage } = wearDown();
    expect(damage[0]).toBe(1);
    expect(damage.at(-1)).toBeGreaterThan(damage[0]);
    expect(damage.length).toBeGreaterThan(4);
  });

  it('leaves the fighter open when the guard breaks, then lets them block again', () => {
    const { sim, b } = duel();
    b.guard = 10;
    const kick = { a: press({ kickJustPressed: true }) };
    while (b.action !== 'hitstun') {
      run(sim, 1, b.action === 'idle' ? kick : {}, { b: BLOCK });
    }
    expect(b.guard).toBe(GUARD.afterBreak);
    run(sim, 55, {}, { b: BLOCK });
    expect(b.action).toBe('block');
  });

  it('gets its guard back faster when not blocking', () => {
    const { sim, a, b } = duel();
    a.guard = b.guard = 20;
    run(sim, 60, {}, { b: BLOCK });
    expect(b.guard).toBeGreaterThan(20);
    expect(a.guard).toBeGreaterThan(b.guard);
  });

  it('shapes the guard to the attack before it lands', () => {
    const { sim, b } = duel();
    run(sim, 2, {}, { b: BLOCK });
    expect(b.guardAgainst).toBeNull();
    run(sim, 2, { a: press({ rightStickAttack: 'leg_kick' }) }, { b: BLOCK });
    expect(b.guardAgainst?.kind).toBe('leg_kick');
    expect(guardPoseFor('leg_kick')).toBe('shin_check');
  });
});

describe('grapples', () => {
  it('beats a block', () => {
    const { sim, b } = duel();
    expect(sim.canGrab(sim.fighters[0])).toBe(true);
    run(sim, 5, { a: GRAB }, { b: BLOCK });
    expect(b.action).toBe('grabbed');
    run(sim, 40, { a: PUNCH }, { b: BLOCK });
    expect(b.hp).toBe(BASE_MAX_HP - GRAPPLE_MOVES.gut_punch.damage);
  });
});

describe('stage', () => {
  it('blocks the way with the crate until it breaks and drops an item', () => {
    const sim = new FightSim(STAGE, { random: noLuck });
    const crate = sim.obstacles.props.find(({ kind }) => kind === 'crate')!;
    const a = addFighter(sim, 'a', 1, crate.x - 120, { facing: 1 });
    run(sim, 60, {}, { a: press({ moveX: 1 }) });
    expect(a.x).toBeLessThan(crate.x - 37);

    const hits = [];
    for (let i = 0; i < 8 && crate.hp > 0; i++) {
      hits.push(...run(sim, 40, { a: PUNCH }));
    }
    expect(crate.hp).toBe(0);
    expect(hits.at(-1)).toMatchObject({ type: 'prop', hit: { isBroken: true, drop: { kind: 'special_charge' } } });

    const events = run(sim, 40, {}, { a: press({ moveX: 1 }) });
    expect(events[0]).toMatchObject({ type: 'pickup' });
    expect(a.storedSpecials).toBe(1);
  });

  describe('around a parked car', () => {
    const street = () => {
      const sim = new FightSim(STAGE, { random: noLuck, props: [{ kind: 'car', x: 0, look: 'blue' }] });
      return { sim, car: sim.obstacles.props[0] };
    };
    const ROOF_Y = STAGE.groundY - 94;
    const HOOD_Y = STAGE.groundY - 58;
    const putOn = (fighter: Fighter, y: number): void => {
      fighter.y = y;
      fighter.isGrounded = true;
    };

    it('lets fighters walk past it, or jump onto the hood and then the roof', () => {
      const { sim } = street();
      const a = addFighter(sim, 'a', 1, -230);
      run(sim, 150, {}, { a: press({ moveX: 1 }) });
      expect([a.x > 170, a.y]).toEqual([true, STAGE.groundY]);

      const b = addFighter(sim, 'b', 1, 110);
      run(sim, 60, { b: press({ jumpJustPressed: true }) });
      expect(b.y).toBe(HOOD_Y);
      run(sim, 12, { b: press({ jumpJustPressed: true }) });
      b.x = 20;
      run(sim, 60);
      expect(b.y).toBe(ROOF_Y);
    });

    it('is dented by a takedown on top of it, where they land, and is mended for the next round', () => {
      const { sim, car } = street();
      const a = addFighter(sim, 'a', 1, -60);
      const b = addFighter(sim, 'b', 2, -10);
      putOn(a, ROOF_Y);
      putOn(b, ROOF_Y);
      const events = run(sim, 40, { a: press({ grabJustPressed: true }) });
      events.push(...run(sim, 160, { a: press({ rightStickAttack: 'leg_kick' }) }));
      const dents = events.filter((event) => event.type === 'prop');
      expect(dents.length).toBeGreaterThan(0);
      expect(dents[0]).toMatchObject({ fighter: b, hit: { isBroken: false } });
      expect(car.dents.some((dent) => dent > 0)).toBe(true);
      sim.resetStage();
      expect(car.dents).toEqual([0, 0, 0]);
    });

    it('takes no damage from a fight on the ground in front of it', () => {
      const { sim, car } = street();
      const a = addFighter(sim, 'a', 1, -40);
      const b = addFighter(sim, 'b', 2, 10);
      run(sim, 60, { a: press({ rightStickAttack: 'high_kick' }) });
      b.action = 'knockdown';
      b.y = STAGE.groundY - 20;
      b.isGrounded = false;
      b.vy = 50;
      run(sim, 60);
      expect([a.y, b.y]).toEqual([STAGE.groundY, STAGE.groundY]);
      expect(car.dents).toEqual([0, 0, 0]);
    });

    it('is no place to hide from the computer, which climbs up and comes back down', () => {
      const { sim } = street();
      const a = addFighter(sim, 'a', 1, -20);
      const b = addFighter(sim, 'b', 2, 330);
      putOn(a, ROOF_Y);
      const ai = new SparringAI('ai_brawler', seededRandom(5));
      const waitUntil = (isDone: () => boolean): boolean => {
        for (let i = 0; i < 60 * 8 && !isDone(); i++) {
          a.hp = a.maxHp;
          sim.step(new Map([['b', ai.computeInput(STEP_SEC, b, a)]]), true);
        }
        return isDone();
      };
      expect(waitUntil(() => b.isGrounded && b.y < STAGE.groundY - 50)).toBe(true);
      a.x = -330;
      putOn(a, STAGE.groundY);
      expect(waitUntil(() => b.isGrounded && b.y === STAGE.groundY)).toBe(true);
    });
  });

  describe('in the classroom', () => {
    const classroom = () => {
      const sim = new FightSim(STAGE, { random: noLuck, props: PLACE_PROPS.classroom });
      return { sim, desk: sim.obstacles.props.find(({ x }) => x === 0)! };
    };

    it('lets fighters walk past a desk, or stand on it', () => {
      const { sim, desk } = classroom();
      const a = addFighter(sim, 'a', 1, -120);
      run(sim, 60, {}, { a: press({ moveX: 1 }) });
      expect(a.x).toBeGreaterThan(60);

      const b = addFighter(sim, 'b', 1, 0);
      b.y = STAGE.groundY - 120;
      b.isGrounded = false;
      b.action = 'fall';
      run(sim, 60);
      expect([b.y, desk.hp]).toEqual([STAGE.groundY - desk.height, desk.maxHp]);
    });

    it('breaks a desk someone is knocked into, and mends it for the next round', () => {
      const { sim, desk } = classroom();
      addFighter(sim, 'a', 1, -190);
      const b = addFighter(sim, 'b', 2, -115);
      const events = run(sim, 90, { a: press({ rightStickAttack: 'high_kick' }) });
      b.vx = 400;
      b.action = 'hitstun';
      b.stateTimerMs = 500;
      events.push(...run(sim, 30));
      const broken = events.filter((event) => event.type === 'prop');
      expect(broken).toHaveLength(1);
      expect(broken[0]).toMatchObject({ fighter: b, hit: { isBroken: true, drop: null } });
      expect(desk.hp).toBe(0);
      sim.resetStage();
      expect(desk.hp).toBe(desk.maxHp);
    });

    it('drops whoever stands on a desk when it is kicked away', () => {
      const { sim, desk } = classroom();
      addFighter(sim, 'a', 1, -95);
      const b = addFighter(sim, 'b', 2, 20);
      b.y = STAGE.groundY - desk.height;
      for (let i = 0; i < 6 && desk.hp > 0; i++) {
        run(sim, 50, { a: press({ rightStickAttack: 'leg_kick' }) });
      }
      run(sim, 60);
      expect([desk.hp, b.y]).toEqual([0, STAGE.groundY]);
    });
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
    run(sim, 5, { a: GRAB, d: GRAB });
    const events = run(sim, 30, { a: PUNCH, d: press({ rightStickAttack: 'high_kick' }) });
    expect(events.map((e) => e.type === 'grapple' && [e.attacker.id, e.victim.id, e.move])).toEqual(
      expect.arrayContaining([
        ['a', 'b', 'gut_punch'],
        ['d', 'c', 'knee'],
      ]),
    );
  });

  it('a hit from someone else breaks a grapple', () => {
    const sim = new FightSim(STAGE, { random: noLuck });
    const a = addFighter(sim, 'a', 1, 0);
    const b = addFighter(sim, 'b', 2, 60);
    addFighter(sim, 'c', 2, -60);
    const events = run(sim, 20, { a: GRAB, c: PUNCH });
    expect(events.map((e) => e.type)).toEqual(['hold', 'strike']);
    expect(a.hp).toBeLessThan(BASE_MAX_HP);
    expect(b.hp).toBe(BASE_MAX_HP);
    expect(b.action).toBe('idle');
  });

  it('frees the other fighter when someone leaves mid-grapple', () => {
    const { sim, a, b } = duel();
    run(sim, 3, { a: GRAB });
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
      const grab = GRAB;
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
