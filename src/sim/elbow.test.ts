import { describe, expect, it } from 'vitest';
import { ATTACK_SPECS } from './attackSpecs';

describe('elbow', () => {
  it('ties the uppercut as the hardest basic hand strike', () => {
    const others = ['jab', 'cross', 'hook', 'body_shot', 'low_punch'] as const;
    expect(ATTACK_SPECS.elbow.damage).toBe(ATTACK_SPECS.uppercut.damage);
    for (const kind of others) expect(ATTACK_SPECS.elbow.damage).toBeGreaterThan(ATTACK_SPECS[kind].damage);
  });
});
