import type { GuardPose } from '../data/guards';

interface Vec2 {
  x: number;
  y: number;
}

/** Joint positions relative to the feet: +x is forward and -y is up. */
export interface GuardShape {
  hip: Vec2;
  shoulder: Vec2;
  headOffset: Vec2;
  frontHand: Vec2;
  backHand: Vec2;
  frontFoot: Vec2;
  backFoot: Vec2;
  /** The arms bend upward at the elbow instead of downward. */
  elbowsOut?: boolean;
  /** Where the guard's arc is drawn, and how far it tips up (negative) or down. */
  arc: Vec2 & { tilt: number };
}

const HIGH_ARMS: GuardShape = {
  hip: { x: -2, y: -60 },
  shoulder: { x: 2, y: -98 },
  headOffset: { x: 0, y: -19 },
  frontHand: { x: 20, y: -114 },
  backHand: { x: 16, y: -106 },
  frontFoot: { x: 19, y: 0 },
  backFoot: { x: -18, y: 0 },
  arc: { x: 12, y: -88, tilt: 0 },
};

export const STANDING_GUARDS: Record<GuardPose, GuardShape> = {
  high_arms: HIGH_ARMS,
  head_shield: {
    ...HIGH_ARMS,
    hip: { x: 0, y: -59 },
    shoulder: { x: -6, y: -96 },
    headOffset: { x: -5, y: -18 },
    frontHand: { x: 9, y: -132 },
    backHand: { x: 15, y: -112 },
    arc: { x: 4, y: -112, tilt: -0.25 },
  },
  elbows_in: {
    ...HIGH_ARMS,
    hip: { x: -4, y: -57 },
    shoulder: { x: 5, y: -92 },
    headOffset: { x: 4, y: -18 },
    frontHand: { x: 22, y: -100 },
    backHand: { x: 16, y: -93 },
    arc: { x: 12, y: -80, tilt: 0 },
  },
  leg_shield: {
    ...HIGH_ARMS,
    hip: { x: -7, y: -63 },
    shoulder: { x: -3, y: -99 },
    headOffset: { x: 2, y: -18 },
    frontHand: { x: 22, y: -112 },
    backHand: { x: 14, y: -108 },
    frontFoot: { x: 21, y: -46 },
    backFoot: { x: -10, y: 0 },
    arc: { x: 14, y: -76, tilt: 0 },
  },
  palms_down: {
    ...HIGH_ARMS,
    hip: { x: -15, y: -56 },
    shoulder: { x: 5, y: -88 },
    headOffset: { x: 7, y: -17 },
    frontHand: { x: 33, y: -62 },
    backHand: { x: 25, y: -58 },
    backFoot: { x: -26, y: 0 },
    elbowsOut: true,
    arc: { x: 10, y: -62, tilt: 0.35 },
  },
  cross_up: {
    ...HIGH_ARMS,
    hip: { x: -3, y: -53 },
    shoulder: { x: 0, y: -89 },
    headOffset: { x: -2, y: -18 },
    frontHand: { x: 7, y: -141 },
    backHand: { x: 24, y: -137 },
    frontFoot: { x: 22, y: 0 },
    backFoot: { x: -22, y: 0 },
    arc: { x: 6, y: -116, tilt: -0.95 },
  },
  low_parry: {
    ...HIGH_ARMS,
    hip: { x: -5, y: -51 },
    shoulder: { x: 7, y: -86 },
    headOffset: { x: 4, y: -18 },
    frontHand: { x: 37, y: -46 },
    backHand: { x: 14, y: -101 },
    frontFoot: { x: 23, y: 0 },
    backFoot: { x: -23, y: 0 },
    arc: { x: 16, y: -44, tilt: 0.3 },
  },
  shin_check: {
    ...HIGH_ARMS,
    hip: { x: -6, y: -63 },
    shoulder: { x: -2, y: -100 },
    frontHand: { x: 21, y: -114 },
    backHand: { x: 14, y: -108 },
    frontFoot: { x: 24, y: -25 },
    backFoot: { x: -9, y: 0 },
    arc: { x: 12, y: -42, tilt: 0.1 },
  },
  leg_lift: {
    ...HIGH_ARMS,
    hip: { x: -9, y: -64 },
    shoulder: { x: 3, y: -99 },
    headOffset: { x: 4, y: -19 },
    frontHand: { x: 29, y: -96 },
    backHand: { x: -18, y: -84 },
    frontFoot: { x: -2, y: -36 },
    backFoot: { x: -10, y: 0 },
    arc: { x: 6, y: -34, tilt: 0.5 },
  },
};

const CROUCHED: GuardShape = {
  hip: { x: -4, y: -35 },
  shoulder: { x: 5, y: -56 },
  headOffset: { x: 3, y: -15 },
  frontHand: { x: 21, y: -67 },
  backHand: { x: 16, y: -60 },
  frontFoot: { x: 21, y: 0 },
  backFoot: { x: -19, y: 0 },
  arc: { x: 12, y: -44, tilt: 0 },
};

const CROUCHED_LOW: GuardShape = {
  ...CROUCHED,
  frontHand: { x: 34, y: -22 },
  backHand: { x: 18, y: -60 },
  arc: { x: 16, y: -26, tilt: 0.2 },
};

const CROUCHED_OVERHEAD: GuardShape = {
  ...CROUCHED,
  shoulder: { x: 3, y: -54 },
  frontHand: { x: 9, y: -102 },
  backHand: { x: 25, y: -98 },
  arc: { x: 8, y: -76, tilt: -0.95 },
};

/** A crouching fighter can't lift a leg, so low attacks all meet the front forearm. */
export function crouchingGuard(pose: GuardPose): GuardShape {
  switch (pose) {
    case 'cross_up':
      return CROUCHED_OVERHEAD;
    case 'low_parry':
    case 'shin_check':
    case 'leg_lift':
    case 'palms_down':
      return CROUCHED_LOW;
    default:
      return CROUCHED;
  }
}
