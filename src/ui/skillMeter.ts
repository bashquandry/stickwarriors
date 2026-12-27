import { MAX_STAT } from '../data/gameDesign';
import type { SkillStat } from '../types';
import { make } from './dom';

export const SKILLS: readonly { id: SkillStat; label: string; effect: string }[] = [
  { id: 'speed', label: 'Speed', effect: 'Move faster' },
  { id: 'strength', label: 'Strength', effect: 'Hit harder' },
  { id: 'endurance', label: 'Endurance', effect: 'More health' },
  { id: 'intuition', label: 'Intuition', effect: 'Auto-block' },
];

/** A row of boxes, one per Skill level. `added` marks the ones about to be bought. */
export function skillMeter(value: number, added = 0): HTMLElement {
  const boxes = Array.from({ length: MAX_STAT }, (_, i) => {
    const box = make('span', 'skill-meter__box');
    box.classList.toggle('is-filled', i < value);
    box.classList.toggle('is-added', i >= value && i < value + added);
    return box;
  });
  const meter = make('div', 'skill-meter', boxes);
  meter.setAttribute('role', 'img');
  meter.setAttribute('aria-label', `${value + added} of ${MAX_STAT}`);
  return meter;
}
