import type { AttackKind } from '../types';
import { ATTACK_SPECS } from '../sim/attackSpecs';

/** How a blocking fighter covers up. It follows the attack coming in, and only changes the look. */
export type GuardPose =
  /** Both forearms up in front of the face. The guard while nothing is coming. */
  | 'high_arms'
  /** A forearm beside the head, leaning away from a high kick. */
  | 'head_shield'
  /** Elbows tucked in to cover the ribs. */
  | 'elbows_in'
  /** The front knee comes up to meet the elbow, closing off the side. */
  | 'leg_shield'
  /** Both palms push down on a rising knee, hips pulled back. */
  | 'palms_down'
  /** Arms crossed overhead, against anything coming down. */
  | 'cross_up'
  /** The front arm sweeps down and out. */
  | 'low_parry'
  /** The front shin is lifted to meet a low kick. */
  | 'shin_check'
  /** The front foot is pulled up out of the way of a sweep or stomp. */
  | 'leg_lift';

/** Attacks that need a different answer from others at the same height. */
const SPECIAL_GUARDS: Partial<Record<AttackKind, GuardPose>> = {
  long_knee: 'palms_down',
  flying_knee: 'palms_down',
  axe_kick: 'cross_up',
  spin_axe_kick: 'cross_up',
  heel_drop: 'cross_up',
  hammer_fist: 'cross_up',
  long_hammer: 'cross_up',
  chopping_elbow: 'cross_up',
  flying_elbow: 'cross_up',
  low_sweep: 'leg_lift',
  foot_sweep: 'leg_lift',
  iron_broom: 'leg_lift',
  spin_sweep: 'leg_lift',
  low_spin: 'leg_lift',
  slide_attack: 'leg_lift',
  scissor_takedown: 'leg_lift',
  stomp: 'leg_lift',
};

/** The guard that answers an attack. New attacks get one from their height and limb. */
export function guardPoseFor(kind: AttackKind): GuardPose {
  const { aimZone, limb } = ATTACK_SPECS[kind];
  const isKick = limb === 'leg';
  const byHeight = {
    high: isKick ? 'head_shield' : 'high_arms',
    mid: isKick ? 'leg_shield' : 'elbows_in',
    low: isKick ? 'shin_check' : 'low_parry',
  } as const;
  return SPECIAL_GUARDS[kind] ?? byHeight[aimZone];
}
