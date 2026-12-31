import type { PadButton } from '../input/gamepad';

/** What a controller button can do. The start button always opens the menu. */
export type PadAction = 'jump' | 'hit' | 'kick' | 'grab' | 'dodge' | 'block' | 'combo' | 'none';
export type MappedButton = Exclude<PadButton, 'start'>;
export type PadLayout = Readonly<Record<MappedButton, PadAction>>;

/** In the order that the buttons page steps through them. */
export const PAD_ACTIONS: ReadonlyArray<PadAction> = [
  'jump',
  'hit',
  'kick',
  'grab',
  'dodge',
  'block',
  'combo',
  'none',
];

/**
 * Clicking a stick in and pulling its trigger do the same, so thumbs never leave the sticks.
 * Block and auto combo need no button: they are down and up on the right stick.
 */
export const DEFAULT_PAD_LAYOUT: PadLayout = {
  l3: 'jump',
  r3: 'grab',
  l2: 'jump',
  r2: 'grab',
  l1: 'dodge',
  r1: 'none',
  south: 'jump',
  west: 'hit',
  east: 'kick',
  north: 'grab',
};

export const MAPPED_BUTTONS = Object.keys(DEFAULT_PAD_LAYOUT) as MappedButton[];

/** Reads a saved layout. Anything missing or unknown gets its usual action. */
export function readPadLayout(saved: unknown): PadLayout {
  const source = (saved && typeof saved === 'object' ? saved : {}) as Record<string, unknown>;
  const layout = { ...DEFAULT_PAD_LAYOUT };
  for (const button of MAPPED_BUTTONS) {
    const action = PAD_ACTIONS.find((known) => known === source[button]);
    if (action) {
      layout[button] = action;
    }
  }
  return layout;
}
