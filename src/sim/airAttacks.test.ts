import { describe, expect, it } from 'vitest';
import { BASE_MAX_HP } from '../data/gameDesign';
import { STYLE_IDS, STYLES } from '../data/styles';
import type { AimSpot, FightingStyle, RightStickSector } from '../types';
import { FightSim } from './FightSim';
import { addFighter, noLuck, press, run, STAGE } from './testHelpers';

const SPOTS: readonly [AimSpot, RightStickSector][] = [
  ['hit_high', 'hook'],
  ['hit_mid', 'elbow'],
  ['hit_low', 'body_shot'],
  ['kick_high', 'higher_kick'],
  ['kick_mid', 'straight_kick'],
  ['kick_low', 'leg_kick'],
];
const JUMP = press({ jumpJustPressed: true });
const FORWARD = press({ jumpJustPressed: true, moveX: 1 });

function duel(style: FightingStyle, gap: number) {
  const sim = new FightSim(STAGE, { random: noLuck });
  const a = addFighter(sim, 'a', 1, -gap / 2, { style });
  return { sim, a, b: addFighter(sim, 'b', 2, gap / 2) };
}

describe('attacks in the air', () => {
  const choices = STYLE_IDS.flatMap((style) =>
    SPOTS.map(([spot, sector]) => ({ style, spot, sector, kind: STYLES[style].strikes[`air_${spot}`] })),
  );

  it.each(choices)('$style lands a $kind from $spot, near or far, early or late', ({ style, sector, kind }) => {
    for (const gap of [60, 110, 180]) {
      for (const wait of [1, 12, 26, 34]) {
        const { sim, a, b } = duel(style, gap);
        const events = [
          ...run(sim, wait, { a: gap > 100 ? FORWARD : JUMP }),
          ...run(sim, 50, { a: press({ rightStickAttack: sector }) }),
        ];
        expect(events, `${gap} px, ${wait} steps`).toMatchObject([{ type: 'strike', attack: { kind } }]);
        expect(b.hp).toBeLessThan(BASE_MAX_HP);
        expect(a.action).toBe('idle');
      }
    }
  });

  it('come out when jump and attack are pressed together, in either order', () => {
    const kick = press({ rightStickAttack: 'straight_kick' });
    for (const [first, second] of [
      [press({ rightStickAttack: 'straight_kick', jumpJustPressed: true }), press({})],
      [kick, FORWARD],
      [FORWARD, kick],
    ]) {
      const { sim } = duel('street', 110);
      const events = [...run(sim, 3, { a: first }), ...run(sim, 50, { a: second })];
      expect(events).toMatchObject([{ type: 'strike', attack: { kind: 'air_kick' } }]);
    }
  });

  it('turn around after jumping over the opponent', () => {
    const { sim, a } = duel('street', 60);
    run(sim, 26, { a: FORWARD }, { a: press({ moveX: 1 }) });
    expect(a.x).toBeGreaterThan(30);
    expect(run(sim, 40, { a: press({ kickJustPressed: true }) })).toMatchObject([{ type: 'strike' }]);
    expect(a.facing).toBe(-1);
  });

  it('happen once per jump, and the next jump can be pressed just before landing', () => {
    const { sim, a } = duel('street', 600);
    run(sim, 12, { a: JUMP });
    run(sim, 8, { a: press({ kickJustPressed: true }) });
    expect(a.currentAttack?.kind).toBe('air_kick');
    let steps = 0;
    while (!a.isGrounded && steps < 60) {
      run(sim, 1, { a: JUMP });
      steps += 1;
    }
    run(sim, 2);
    expect(a.isGrounded).toBe(false);
  });
});
