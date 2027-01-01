import { describe, expect, it } from 'vitest';
import type { InputState } from '../types';
import { ArenaMatch } from './ArenaMatch';
import type { Fighter } from './Fighter';
import { FightSim } from './FightSim';
import { addFighter, noLuck, press, STAGE } from './testHelpers';

function arena() {
  const sim = new FightSim(STAGE, { random: noLuck });
  const a = addFighter(sim, 'a', 1, -30);
  const b = addFighter(sim, 'b', 2, 30);
  const match = new ArenaMatch(sim, [
    { fighter: a, x: -30, facing: 1 },
    { fighter: b, x: 30, facing: -1 },
  ]);
  return { match, a, b };
}

function stepUntil(match: ArenaMatch, phase: ArenaMatch['phase'], input?: [string, InputState]) {
  for (let i = 0; match.phase !== phase; i++) {
    expect(i).toBeLessThan(600);
    match.step(new Map(input ? [input] : []));
  }
}

function winRound(match: ArenaMatch, winner: Fighter, loser: Fighter): void {
  stepUntil(match, 'fight');
  loser.hp = 1;
  stepUntil(match, 'ko', [winner.id, press({ punchJustPressed: true })]);
}

describe('ArenaMatch', () => {
  it('ignores input during the intro', () => {
    const { match, a } = arena();
    const input = new Map([['a', press({ moveX: -1 })]]);
    match.step(input);
    expect(match.phase).toBe('intro');
    expect(a.x).toBe(-30);
    stepUntil(match, 'fight', ['a', press({ moveX: -1 })]);
    expect(a.x).toBeLessThan(-30);
  });

  it('accepts input exactly on the steps that use it', () => {
    const { match } = arena();
    for (let i = 0; i < 40; i++) {
      const accepted = match.acceptsInput;
      match.step(new Map());
      expect(accepted).toBe(match.phase === 'fight');
    }
    expect(match.phase).toBe('fight');
  });

  it('awards the round, waits for the next one, then resets both fighters', () => {
    const { match, a, b } = arena();
    winRound(match, a, b);
    expect(match.lastWinner).toBe(1);
    expect(a.action).toBe('victory');
    stepUntil(match, 'between_rounds');
    match.startNextRound();
    expect(match.roundNumber).toBe(2);
    expect(match.roundsWon(1)).toBe(1);
    expect([a.x, b.x, b.hp, b.action]).toEqual([-30, 30, b.maxHp, 'idle']);
  });

  it('counts down 3, 2, 1 before the next round, ignoring input until it starts', () => {
    const { match, a, b } = arena();
    expect(match.countdown).toBeNull();
    winRound(match, a, b);
    stepUntil(match, 'between_rounds');
    match.startNextRound();

    const shown: Array<number | null> = [match.countdown];
    const isFighting = (): boolean => match.phase === 'fight';
    let steps = 0;
    while (!isFighting()) {
      expect(a.x).toBe(-30);
      const accepted = match.acceptsInput;
      match.step(new Map([['a', press({ moveX: -1 })]]));
      expect(accepted).toBe(isFighting());
      steps += 1;
      expect(steps).toBeLessThan(600);
      if (match.countdown !== shown[shown.length - 1]) {
        shown.push(match.countdown);
      }
    }
    expect(shown).toEqual([3, 2, 1, null]);
    expect(Math.abs(steps - 180)).toBeLessThanOrEqual(1);
    expect(a.x).toBeLessThan(-30);
  });

  it('is won by the first to two rounds, and then starts over', () => {
    const { match, a, b } = arena();
    winRound(match, b, a);
    stepUntil(match, 'between_rounds');
    match.startNextRound();
    winRound(match, b, a);
    expect(match.hasWonMatch(2)).toBe(true);
    stepUntil(match, 'between_rounds');
    match.startNextRound();
    expect([match.roundNumber, match.roundsWon(2)]).toEqual([1, 0]);
  });

  it('counts a double knockout for nobody', () => {
    const { match, a, b } = arena();
    stepUntil(match, 'fight');
    a.hp = 0;
    b.hp = 0;
    match.step(new Map());
    expect(match.phase).toBe('ko');
    expect(match.lastWinner).toBeNull();
    expect([match.roundsWon(1), match.roundsWon(2)]).toEqual([0, 0]);
  });

  it('can open with a full countdown', () => {
    const { match: arenaMatch } = arena();
    const match = new ArenaMatch(arenaMatch.sim, [], { opening: 'countdown' });
    expect(match.countdown).toBe(3);
    match.restart();
    expect(match.countdown).toBe(3);
  });

  it('fights all three rounds of training, whoever wins them', () => {
    const { match: arenaMatch, b } = arena();
    const match = new ArenaMatch(
      arenaMatch.sim,
      arenaMatch.sim.fighters.map((fighter, i) => ({ fighter, x: i * 360 - 180, facing: i === 0 ? 1 : -1 })),
      { playsEveryRound: true },
    );
    for (let round = 1; round <= 3; round++) {
      expect([match.roundNumber, match.isOver]).toEqual([round, false]);
      stepUntil(match, 'fight');
      b.hp = 0;
      match.step(new Map());
      expect(match.isOver).toBe(round === 3);
      stepUntil(match, 'between_rounds');
      if (round < 3) {
        match.startNextRound();
      }
    }
  });
});
