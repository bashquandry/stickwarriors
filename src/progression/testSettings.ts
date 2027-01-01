import { POINTS } from '../data/career';

/**
 * Shortcuts for testing, read from the game's address:
 * - ?points=1 fills a slot with that many points instead of the usual number.
 * - ?unlock opens every mode, and every style and move in the free modes.
 */
export interface TestSettings {
  pointsPerSlot: number;
  isAllOpen: boolean;
}

export function readTestSettings(search: string): TestSettings {
  const params = new URLSearchParams(search);
  const points = Number(params.get('points'));
  return {
    pointsPerSlot: Number.isInteger(points) && points > 0 ? points : POINTS.perSlot,
    isAllOpen: params.has('unlock'),
  };
}

export const TEST_SETTINGS = readTestSettings(typeof window === 'undefined' ? '' : (window.location?.search ?? ''));
