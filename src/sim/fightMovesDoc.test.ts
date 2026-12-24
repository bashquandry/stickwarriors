import { expect, it } from 'vitest';
import doc from '../../docs/FIGHT_MOVES.md?raw';
import { GRAPPLE_MOVES } from '../data/gameDesign';
import { ATTACK_SPECS } from './attackSpecs';

const moves = Object.entries({ ...ATTACK_SPECS, ...GRAPPLE_MOVES });

it.each(moves)('docs/FIGHT_MOVES.md lists %s with its damage', (name, { damage }) => {
  const row = doc.split('\n').find((line) => line.startsWith('|') && line.includes(`| \`${name}\` |`));
  expect(row).toMatch(new RegExp(`\\b${damage} \\|`));
});
