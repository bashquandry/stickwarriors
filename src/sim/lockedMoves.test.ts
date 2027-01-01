import { describe, expect, it } from 'vitest';
import { SparringAI } from '../ai/SparringAI';
import { howTo, knownGrapple, knownStrike, lockedMoves, moveName, STYLE_CAREERS, styleCareer, UNLOCKS_PER_STYLE } from '../data/career';
import { STYLE_IDS, STYLES, type StrikeSlot } from '../data/styles';
import type { AimSpot, AttackKind, FightingStyle, RightStickSector } from '../types';
import { FightSim } from './FightSim';
import { STEP_SEC } from './FixedStepper';
import { seededRandom } from './random';
import { addFighter, noLuck, press, run, STAGE } from './testHelpers';

const SLOTS = Object.keys(STYLES.street.strikes) as StrikeSlot[];
const SPOTS = Object.keys(STYLES.street.grapples) as AimSpot[];

function beginner(style: FightingStyle = 'street', gap = 76, learned = 0) {
  const sim = new FightSim(STAGE, { random: noLuck });
  const a = addFighter(sim, 'a', 1, -gap / 2, { style, locked: lockedMoves(style, learned, false), canPerfectBlock: true });
  const b = addFighter(sim, 'b', 2, gap / 2);
  return { sim, a, b };
}

describe.each(STYLE_IDS)('%s', (style) => {
  const { unlocks, ranks } = STYLE_CAREERS[style as Exclude<FightingStyle, 'boxing'>];

  it('teaches each of its moves once, and nothing it never uses', () => {
    expect(unlocks).toHaveLength(UNLOCKS_PER_STYLE);
    expect(ranks).toHaveLength(UNLOCKS_PER_STYLE + 1);
    const moves = unlocks.flatMap((unlock) => unlock.moves);
    expect(new Set(moves).size).toBe(moves.length);
    for (const move of moves) {
      expect(moveName(move)).toBeTruthy();
    }
    const { strikes, followUps, surprises, grapples } = STYLES[style];
    const used = new Set<string>([
      ...Object.values(strikes), ...Object.values(followUps), ...surprises.map(({ strike }) => strike),
      ...Object.values(grapples), 'slide_attack', 'perfect_block', 'roll', 'backflip',
    ]);
    expect(moves.filter((move) => !used.has(move))).toEqual([]);
  });

  it('always has a known move for every press', () => {
    for (let learned = 0; learned <= UNLOCKS_PER_STYLE; learned++) {
      const locked = lockedMoves(style, learned, false);
      for (const slot of SLOTS) {
        const kind = knownStrike(style, slot, locked);
        expect(kind, `${slot} after ${learned}`).toBeTruthy();
        expect(locked.has(kind)).toBe(false);
      }
      for (const spot of SPOTS) {
        expect(locked.has(knownGrapple(style, spot, locked))).toBe(false);
      }
    }
  });
});

it('gives Street Fighting the starting moves Stefan picked', () => {
  const locked = lockedMoves('street', 0, false);
  const starting = SLOTS.map((slot) => knownStrike('street', slot, locked));
  expect([...new Set(starting)].sort()).toEqual(
    ['uppercut', 'hook', 'elbow', 'jab', 'body_shot', 'low_punch', 'front_kick', 'leg_kick', 'stomp', 'air_punch'].sort(),
  );
  expect(styleCareer('boxing')).toBe(styleCareer('street'));
  expect(howTo('street', 'lower_kick')).toBe('Kick, below the middle');
});

it('throws the nearest known strike in place of a locked one', () => {
  const kindOf = (slot: RightStickSector, learned: number): AttackKind | undefined => {
    const { sim, a } = beginner('street', 300, learned);
    run(sim, 2, { a: press({ rightStickAttack: slot }) });
    return a.currentAttack?.kind;
  };
  expect([kindOf('high_kick', 0), kindOf('high_kick', 1)]).toEqual(['front_kick', 'high_kick']);
  expect([kindOf('low_sweep', 1), kindOf('low_sweep', 2)]).toEqual(['leg_kick', 'low_sweep']);
});

it('has no slide, roll, backflip or combination kick until they are learned', () => {
  const { sim, a } = beginner('street', 300);
  for (const moveX of [1, -1]) {
    run(sim, 20, { a: press({ moveX, aimY: 1, crouchHeld: true, downDiagonalJustPressed: true }) });
    expect(['idle', 'crouch', 'walk']).toContain(a.action);
  }
  run(sim, 2, { a: press({ moveX: -1, jumpJustPressed: true }) });
  expect(a.action).toBe('jump');
  run(sim, 90);
  run(sim, 13, { a: press({ rightStickAttack: 'straight_punch' }) });
  run(sim, 12, { a: press({ rightStickAttack: 'straight_kick' }) });
  expect(a.currentAttack?.kind).toBe('front_kick');
});

it('blocks a well-timed block the plain way until perfect blocks are learned', () => {
  for (const learned of [4, 5]) {
    const { sim } = beginner('street', 76, learned);
    run(sim, 2, { b: press({ rightStickAttack: 'hook' }) });
    const events = run(sim, 20, {}, { a: press({ blockHeld: true }) });
    expect(events[0].type).toBe(learned === 5 ? 'caught' : 'strike');
  }
});

it('lets a beginner pull a dizzy opponent down for a ground move, until they know a throw', () => {
  const grabDizzy = (learned: number): string[] => {
    const { sim, b } = beginner('street', 70, learned);
    b.action = 'stunned';
    b.stateTimerMs = 1000;
    const events = run(sim, 75, { a: press({ grabJustPressed: true }) });
    events.push(...run(sim, 40, { a: press({ grabJustPressed: true }) }));
    return events.map((event) => (event.type === 'grapple' ? event.move : event.type));
  };
  const [pull, ground] = grabDizzy(0);
  expect(pull).toBe('arm_drag');
  expect(['ground_pound', 'head_smash', 'ground_stomp']).toContain(ground);
  expect(grabDizzy(3)[0]).toBe('hold');
});

it('never has a computer opponent use a move it has not learned', () => {
  for (const [i, style] of STYLE_IDS.entries()) {
    const random = seededRandom(i + 5);
    const sim = new FightSim(STAGE, { random });
    const locked = lockedMoves(style, 1, false);
    const a = addFighter(sim, 'a', 1, -100, { style, locked });
    const b = addFighter(sim, 'b', 2, 100, { style, locked });
    const ais = [new SparringAI('ai_brawler', random), new SparringAI('ai_brawler', random)];
    const used = new Set<string>();
    for (let step = 0; step < 60 * 60; step++) {
      a.hp = b.hp = 200;
      sim.step(new Map([['a', ais[0].computeInput(STEP_SEC, a, b)], ['b', ais[1].computeInput(STEP_SEC, b, a)]]));
      for (const event of sim.takeEvents()) {
        if (event.type === 'strike' && !event.attack.combo) {
          used.add(event.attack.kind);
        } else if (event.type === 'grapple') {
          used.add(event.move);
        }
      }
    }
    expect([...used].filter((move) => locked.has(move as AttackKind))).toEqual([]);
    expect(used.size).toBeGreaterThan(5);
  }
});
