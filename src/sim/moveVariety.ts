import type { SurpriseStrike } from '../data/styles';
import type { AttackKind } from '../types';

/**
 * Now and then swaps a standing strike for a flashier one from the same style that covers the
 * same height.
 *
 * @param opponentDistance How far away the opponent is, center to center.
 * @param random The fight's own source of chance, so fights stay repeatable.
 */
export function varyAttack(
  kind: AttackKind,
  surprises: readonly SurpriseStrike[],
  opponentDistance: number,
  random: () => number,
): AttackKind {
  const surprise = surprises.find(
    ({ replaces, withinPx = Infinity }) => replaces.includes(kind) && opponentDistance <= withinPx,
  );
  return surprise && random() < surprise.chance ? surprise.strike : kind;
}
