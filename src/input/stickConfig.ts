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

export type LeftStickFeel = Readonly<Record<keyof typeof LEFT_STICK, number>>;

export const RIGHT_STICK = {
  /** Closer to the center than this is neutral, and re-arms the next attack. */
  centerMax: 0.38,
  /** Pushing past this triggers a zone. */
  zoneMin: 0.42,
  /** Coming back closer than this leaves the zone. */
  zoneExit: 0.42,
  /** Minimum gap between attacks when rolling the thumb around the rim. */
  sweepCadenceMs: 140,
  /** How far past a zone's edge the thumb must go before switching zones. */
  edgeStickinessDeg: 3,
  /** Resting on the center this long grabs, the same as a quick tap there. */
  grabHoldMs: 200,
  specialHoldMs: 320,
} as const;

/** How far a stick must be pushed. */
export type StickFeel = Record<'centerMax' | 'zoneMin' | 'zoneExit' | 'edgeStickinessDeg', number>;

/**
 * Tuning for a plugged-in controller. Its stick springs through the middle on the way out and
 * back, so what counts as a push is decided by StickPushReader.
 */
export const GAMEPAD = {
  /** Raw stick travel that counts as resting, and as fully pushed. */
  deadzone: 0.18,
  rim: 0.92,
  /** How far a trigger must be pulled to count as pressed. */
  pressedAt: 0.4,
  /** Ducking and jumping need a clearer tilt than on the screen, as this thumb is always on the stick. */
  leftStick: {
    ...LEFT_STICK,
    jumpThreshold: -0.65,
    crouchThreshold: 0.65,
    diagYThreshold: 0.55,
  },
  /** How far up or down the left stick aims the hit and kick buttons. */
  buttonAim: 0.35,
  push: {
    /** A push this far counts once it stops going outward, and one past `fullMin` counts at once. */
    lightMin: 0.5,
    fullMin: 0.8,
    /** Coming back this much ends the push, and going out this much again starts another. */
    letGo: 0.22,
    repeatRise: 0.18,
    /** Moving less than `growth` for this long is having stopped. */
    growth: 0.04,
    settleMs: 25,
    /** Pointing this far from where it was is another push, even without passing the middle. */
    turnDeg: 75,
  },
  /** Once StickPushReader has found a push, all of it is in a zone. */
  rightStick: {
    centerMax: 0.3,
    zoneMin: 0,
    zoneExit: 0,
    edgeStickinessDeg: 8,
  },
  /** The right stick while holding an opponent, where the zones are wide enough for a short push. */
  holdStick: {
    centerMax: 0.4,
    zoneMin: 0.6,
    zoneExit: 0.45,
    edgeStickinessDeg: 8,
  },
  /** Holding a direction in a menu moves again after this long, then at this pace. */
  menuRepeatDelayMs: 380,
  menuRepeatMs: 130,
  /** Pages that open by themselves ignore buttons this long, as the player may still be fighting. */
  menuGuardMs: 500,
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

/**
 * A controller's zones while holding an opponent. A hold has just six choices, and no use for
 * block or auto combo, so their space goes to the others. Straight down is the low hit, which is
 * the flip in most styles, as a stick pulled down rarely lands far to the left.
 */
export const HOLD_STICK_ZONES: ReadonlyArray<StickZone> = [
  { id: 'high_kick', startDeg: -90, endDeg: -30, tone: 'kick' },
  { id: 'straight_kick', startDeg: -30, endDeg: 25, tone: 'kick' },
  { id: 'leg_kick', startDeg: 25, endDeg: 70, tone: 'kick' },
  { id: 'low_punch', startDeg: 70, endDeg: 155, tone: 'hit' },
  { id: 'straight_punch', startDeg: 155, endDeg: 210, tone: 'hit' },
  { id: 'hook', startDeg: 210, endDeg: 270, tone: 'hit' },
];

function isWithinZone(zone: StickZone, angleDeg: number, marginDeg = 0): boolean {
  const middle = (zone.startDeg + zone.endDeg) * 0.5;
  const halfWidth = (zone.endDeg - zone.startDeg) * 0.5 + marginDeg;
  const offset = ((((angleDeg - middle + 180) % 360) + 360) % 360) - 180;
  return Math.abs(offset) <= halfWidth;
}

/** Finds the zone at an angle, favoring the previous zone near a shared edge. */
export function findStickZone(
  angleDeg: number,
  previous: StickZone | null,
  edgeStickinessDeg: number = RIGHT_STICK.edgeStickinessDeg,
  zones: ReadonlyArray<StickZone> = RIGHT_STICK_ZONES,
): StickZone {
  if (previous && isWithinZone(previous, angleDeg, edgeStickinessDeg)) {
    return previous;
  }
  return zones.find((zone) => isWithinZone(zone, angleDeg)) ?? zones[0];
}
