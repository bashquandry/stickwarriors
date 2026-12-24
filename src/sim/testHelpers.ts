import type { InputState, StageConfig } from '../types';
import type { Fighter, FighterOptions } from './Fighter';
import type { FightEvent, FightSim } from './FightSim';
import { neutralInput } from './input';

export const STAGE: StageConfig = { worldLeft: -900, worldRight: 900, groundY: 420 };

/** Never triggers chance-based rules, such as automatic blocks. */
export const noLuck = (): number => 0.999;

export function seededRandom(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state * 1664525 + 1013904223) % 4294967296;
    return state / 4294967296;
  };
}

export function press(patch: Partial<InputState>): InputState {
  return { ...neutralInput(), ...patch };
}

export function addFighter(
  sim: FightSim,
  id: string,
  team: number,
  startX: number,
  patch: Partial<FighterOptions> = {},
): Fighter {
  return sim.addFighter({ id, name: id, team, startX, facing: startX > 0 ? -1 : 1, ...patch });
}

/** Presses the given controls on the first step only, then runs on with `held`. */
export function run(
  sim: FightSim,
  steps: number,
  first: Record<string, InputState> = {},
  held: Record<string, InputState> = {},
): FightEvent[] {
  const events: FightEvent[] = [];
  for (let i = 0; i < steps; i++) {
    sim.step(new Map(Object.entries(i === 0 ? { ...held, ...first } : held)));
    events.push(...sim.takeEvents());
  }
  return events;
}
