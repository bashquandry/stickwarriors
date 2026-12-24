import { MOVE_VARIETY } from '../data/gameDesign';
import type { AttackKind } from '../types';

/**
 * Now and then swaps a standing punch or kick for a flashier one that covers the same height.
 * Moves that depend on height or footwork, such as uppercuts, body shots, sweeps and air
 * attacks, never change.
 *
 * @param opponentDistance How far away the opponent is, center to center.
 * @param random The fight's own source of chance, so fights stay repeatable.
 */
export function varyAttack(
  kind: AttackKind,
  opponentDistance: number,
  random: () => number,
): AttackKind {
  switch (kind) {
    case 'jab':
    case 'cross':
    case 'hook':
    case 'elbow':
      if (random() >= MOVE_VARIETY.spinningPunchChance) {
        return kind;
      }
      return opponentDistance <= MOVE_VARIETY.spinningElbowRangePx
        ? 'spinning_elbow'
        : 'spinning_backhand';
    case 'front_kick':
    case 'lower_kick':
      return random() < MOVE_VARIETY.sideKickChance ? 'side_kick' : kind;
    case 'high_kick':
    case 'higher_kick':
      return random() < MOVE_VARIETY.roundhouseChance ? 'roundhouse_kick' : kind;
    default:
      return kind;
  }
}
