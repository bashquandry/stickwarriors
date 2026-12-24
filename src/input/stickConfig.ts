import type { RightStickSector } from '../types';

/**
 * Tuning for the on-screen sticks. Distances are fractions of the stick's radius,
 * angles are degrees (0 = right, 90 = down, -90 = up), times are milliseconds.
 */
export const LEFT_STICK = {
  deadzoneX: 0.14,
  jumpThreshold: -0.48,
  jumpRearm: -0.25,
  aimUpThreshold: -0.28,
  crouchThreshold: 0.44,
  diagYThreshold: 0.42,
  diagXThreshold: 0.38,
  diagRearmY: 0.28,
} as const;

export const RIGHT_STICK = {
  /** Closer to the center than this is neutral, and re-arms the next attack. */
  centerMax: 0.38,
  /** Pushing past this triggers a zone. */
  zoneMin: 0.42,
  /** Minimum gap between attacks when rolling the thumb around the rim. */
  sweepCadenceMs: 140,
  /** How far past a zone's edge the thumb must go before switching zones. */
  edgeStickinessDeg: 3,
  /** A touch shorter than this that never leaves the center is a grapple tap. */
  tapMaxMs: 220,
  /** Pressing again this soon after a tap, and holding, arms the roll throw. */
  tapThenHoldMs: 300,
  /** How long the center must be held before rolling out of it is a grapple move. */
  grappleHoldMinMs: 120,
  /** How long the thumb has to finish a roll after leaving the center, such as down then back. */
  grappleRollMs: 300,
  specialHoldMs: 320,
} as const;

export type StickZoneId = RightStickSector | 'special' | 'block';
export type StickZoneTone = 'hit' | 'kick' | 'special' | 'block';

export interface StickZone {
  id: StickZoneId;
  startDeg: number;
  endDeg: number;
  tone: StickZoneTone;
}

/** Zones clockwise from the top. They must cover the full circle without gaps. */
export const RIGHT_STICK_ZONES: ReadonlyArray<StickZone> = [
  { id: 'special', startDeg: -108, endDeg: -72, tone: 'special' },
  { id: 'high_kick', startDeg: -72, endDeg: -44, tone: 'kick' },
  { id: 'higher_kick', startDeg: -44, endDeg: -15, tone: 'kick' },
  { id: 'straight_kick', startDeg: -15, endDeg: 13, tone: 'kick' },
  { id: 'lower_kick', startDeg: 13, endDeg: 33, tone: 'kick' },
  // Becomes a sweep while ducking.
  { id: 'leg_kick', startDeg: 33, endDeg: 54, tone: 'kick' },
  { id: 'stomp', startDeg: 54, endDeg: 74, tone: 'kick' },
  { id: 'block', startDeg: 74, endDeg: 106, tone: 'block' },
  { id: 'low_punch', startDeg: 106, endDeg: 134, tone: 'hit' },
  { id: 'body_shot', startDeg: 134, endDeg: 162, tone: 'hit' },
  { id: 'straight_punch', startDeg: 162, endDeg: 186, tone: 'hit' },
  { id: 'elbow', startDeg: 186, endDeg: 206, tone: 'hit' },
  { id: 'hook', startDeg: 206, endDeg: 228, tone: 'hit' },
  { id: 'uppercut', startDeg: 228, endDeg: 252, tone: 'hit' },
];

function isWithinZone(zone: StickZone, angleDeg: number, marginDeg = 0): boolean {
  const middle = (zone.startDeg + zone.endDeg) * 0.5;
  const halfWidth = (zone.endDeg - zone.startDeg) * 0.5 + marginDeg;
  const offset = ((((angleDeg - middle + 180) % 360) + 360) % 360) - 180;
  return Math.abs(offset) <= halfWidth;
}

/** Finds the zone at an angle, favoring the previous zone near a shared edge. */
export function findStickZone(angleDeg: number, previous: StickZone | null): StickZone {
  if (previous && isWithinZone(previous, angleDeg, RIGHT_STICK.edgeStickinessDeg)) {
    return previous;
  }
  return (
    RIGHT_STICK_ZONES.find((zone) => isWithinZone(zone, angleDeg)) ?? RIGHT_STICK_ZONES[0]
  );
}
