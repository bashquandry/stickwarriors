import { describe, expect, it } from 'vitest';
import { BASE_MAX_HP, GRAPPLE_MOVES } from '../data/gameDesign';
import { FightSim } from './FightSim';
import { addFighter, noLuck, press, run, STAGE } from './testHelpers';

/** Two opponents close enough to grab each other. */
function duel() {
  const sim = new FightSim(STAGE, { random: noLuck });
  return { sim, a: addFighter(sim, 'a', 1, -30), b: addFighter(sim, 'b', 2, 30) };
}

describe('grapple combos', () => {
  const HOLD = press({ grappleHold: 'after_tap' });
  const PLAIN_HOLD = press({ grappleHold: 'held' });
  /** The left stick pulled down and to one side, while holding grapple. */
  const roll = (dir: 1 | -1, grappleHold: 'after_tap' | 'held' = 'after_tap') =>
    press({ grappleHold, downDiagonalJustPressed: true, moveX: dir, crouchHeld: true });

  function floored() {
    const fight = duel();
    run(fight.sim, 60, { a: roll(-1) });
    expect(fight.b.isFloored).toBe(true);
    return fight;
  }

  it.each([
    ['the left stick', roll(-1)],
    ['the grapple thumb', press({ grappleHold: 'after_tap', grappleRoll: -1, rightStickAttack: 'low_punch', punchJustPressed: true })],
  ])('throws the opponent behind when rolling back with %s', (_, input) => {
    const { sim, a, b } = duel();
    run(sim, 10, {}, { a: HOLD });
    expect(a.action).toBe('idle');
    const events = run(sim, 60, { a: input });
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({ type: 'grapple', move: 'roll_throw' });
    expect(b.x).toBeLessThan(a.x - 60);
    expect(b.hp).toBe(BASE_MAX_HP - GRAPPLE_MOVES.roll_throw.damage);
    expect(b.isFloored).toBe(true);
  });

  it('keeps the clinch while held after a tap, then throws', () => {
    const { sim, b } = duel();
    run(sim, 6, { a: press({ grappleTaps: 1 }) });
    expect(run(sim, 40, {}, { a: HOLD })).toEqual([]);
    expect(b.action).toBe('grabbed');
    expect(run(sim, 60, { a: roll(-1) })[0]).toMatchObject({ move: 'roll_throw' });
  });

  it('falls back to the tapped move when the hold is let go or lasts too long', () => {
    for (const steps of [30, 200]) {
      const { sim } = duel();
      const events = [
        ...run(sim, steps, { a: press({ grappleTaps: 1, grappleHold: 'after_tap' }) }, { a: HOLD }),
        ...run(sim, 30),
      ];
      expect(events).toMatchObject([{ move: 'headbutt' }]);
    }
  });

  it('rolls away as usual without the tap first, or out of range', () => {
    const near = duel();
    run(near.sim, 3, { a: roll(-1, 'held') });
    expect(near.a.action).toBe('roll');
    const far = duel();
    far.b.x = 200;
    run(far.sim, 3, { a: roll(-1) });
    expect(far.a.action).toBe('roll');
  });

  it('throws in front when there is a wall behind', () => {
    const { sim, a, b } = duel();
    a.x = STAGE.worldLeft + 55;
    b.x = a.x + 60;
    run(sim, 60, { a: roll(-1) });
    expect(b.x).toBeGreaterThan(a.x + 60);
  });

  it('stuns a thrown opponent on the ground for about two seconds', () => {
    const { sim, b } = floored();
    expect(b.getHurtBox()).toBeNull();
    run(sim, 80);
    expect(b.isFloored).toBe(true);
    run(sim, 40);
    expect(b.action).toBe('idle');
  });

  it('pounds a floored opponent four times, then gets off', () => {
    const { sim, a, b } = floored();
    const before = b.hp;
    const { facing } = b;
    expect(sim.canGrab(a)).toBe(true);
    run(sim, 5, {}, { a: PLAIN_HOLD });
    const events = run(sim, 60, { a: roll(-1, 'held') });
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

  it('needs a stunned opponent on the ground, and stops at a knockout', () => {
    const standing = duel();
    run(standing.sim, 3, { a: roll(1, 'held') });
    expect(standing.a.currentAttack?.kind).toBe('slide_attack');

    const { sim, a, b } = floored();
    b.hp = 8;
    const events = run(sim, 100, { a: roll(-1, 'held') });
    expect(events).toHaveLength(2);
    expect(b.action).toBe('ko');
    expect(a.action).toBe('idle');
  });
});
