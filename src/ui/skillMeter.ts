import { BAR_SLOTS, MAX_PLUSES } from '../data/career';
import type { SkillStat } from '../types';
import { make } from './dom';

export const SKILLS: readonly { id: SkillStat; label: string; effect: string }[] = [
  { id: 'speed', label: 'Speed', effect: 'Move and hit faster' },
  { id: 'strength', label: 'Strength', effect: 'Hit harder' },
  { id: 'endurance', label: 'Endurance', effect: 'More health' },
  { id: 'intuition', label: 'Intuition', effect: 'Auto-block' },
];

/** " ++" for a power with two pluses, and nothing before the first. */
export function plusMarks(slots: number): string {
  const pluses = Math.min(MAX_PLUSES, Math.floor(slots / BAR_SLOTS));
  return pluses > 0 ? ` ${'+'.repeat(pluses)}` : '';
}

/** A row of boxes, one per slot. `added` marks the ones about to be filled. */
export function slotMeter(filled: number, added: number, size: number): HTMLElement {
  const boxes = Array.from({ length: size }, (_, i) => {
    const box = make('span', 'skill-meter__box');
    box.classList.toggle('is-filled', i < filled);
    box.classList.toggle('is-added', i >= filled && i < filled + added);
    return box;
  });
  const meter = make('div', 'skill-meter', boxes);
  meter.setAttribute('role', 'img');
  meter.setAttribute('aria-label', `${Math.min(size, filled + added)} of ${size}`);
  return meter;
}
