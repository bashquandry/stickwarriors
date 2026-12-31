import type { GrappleMove } from '../types';
import { sin } from './math';

/** How a held opponent travels through the air during a throw or trip. */
export interface ThrowPath {
  /** Share of the time before landing spent getting a grip. Their feet leave the ground after it. */
  leavesAt: number;
  /** Where they land, measured from the attacker. Below zero is behind the attacker. */
  landsPx: number;
  heightPx: number;
  /** How far the attacker falls or rolls backward. */
  fallsBackPx?: number;
  /** How far toward the opponent the attacker moves while getting back up. */
  risesTowardPx?: number;
  /** The attacker turns their back to the opponent as they load them up. */
  turnsAround?: boolean;
  /** They land on their front, head first, instead of on their back. */
  landsFaceDown?: boolean;
}

/**
 * One throw per style, plus taekwondo's roll throw. Only a throw where the attacker also goes down
 * on their back may carry the opponent over their head.
 */
export const THROW_PATHS = {
  suplex: { leavesAt: 0.28, landsPx: -146, heightPx: 62, risesTowardPx: 50 },
  clinch_dump: { leavesAt: 0.35, landsPx: 104, heightPx: 30 },
  pull_trip: { leavesAt: 0.42, landsPx: -92, heightPx: 12, landsFaceDown: true },
  hip_throw: { leavesAt: 0.3, landsPx: -84, heightPx: 34, turnsAround: true },
  leg_throw: { leavesAt: 0.4, landsPx: 104, heightPx: 34 },
  wrist_throw: { leavesAt: 0.34, landsPx: 92, heightPx: 30 },
  roll_throw: { leavesAt: 0, landsPx: -142, heightPx: 80, fallsBackPx: 46 },
} as const satisfies Partial<Record<GrappleMove, ThrowPath>>;

export type ThrowMove = keyof typeof THROW_PATHS;

export function isThrowMove(move: GrappleMove): move is ThrowMove {
  return Object.hasOwn(THROW_PATHS, move);
}

/** How far through the air the opponent is, from 0 to 1, and how high their feet are. */
export function throwFlight(move: ThrowMove, windup: number): { flight: number; risePx: number } {
  const { leavesAt, heightPx } = THROW_PATHS[move];
  const flight = Math.max(0, windup - leavesAt) / (1 - leavesAt);
  // Ends lower than standing because the body lands flat
  return { flight, risePx: sin(Math.PI * flight) * heightPx - 40 * flight * flight * flight };
}
