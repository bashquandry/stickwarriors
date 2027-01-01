import type { AttackKind } from '../types';
import { POINTS_PER_SKILL_POINT } from '../data/gameDesign';

const BASE_HIT_POINTS: Record<AttackKind, number> = {
  jab: 6,
  cross: 8,
  hook: 8,
  elbow: 7,
  uppercut: 11,
  body_shot: 7,
  low_punch: 6,
  air_punch: 9,
  spinning_backhand: 10,
  spinning_elbow: 10,
  front_kick: 9,
  high_kick: 11,
  higher_kick: 12,
  lower_kick: 8,
  leg_kick: 8,
  low_sweep: 9,
  stomp: 8,
  side_kick: 11,
  roundhouse_kick: 13,
  air_kick: 10,
  slide_attack: 9,
  haymaker: 12,
  rising_elbow: 11,
  teep: 9,
  flying_knee: 11,
  double_round_kick: 6,
  axe_kick: 13,
  cut_kick: 7,
  tornado_kick: 12,
  back_kick: 12,
  hook_kick: 13,
  two_hand_push: 5,
  quick_push: 4,
  shoulder_push: 6,
  arm_pull: 7,
  body_punch: 8,
  quick_kick: 7,
  quick_high_kick: 8,
  slicing_elbow: 8,
  chopping_elbow: 11,
  long_knee: 10,
  shin_high: 13,
  shin_body: 11,
  shin_low: 9,
  flying_spin_kick: 12,
  heel_drop: 12,
  hammer_fist: 11,
  dive_punch: 9,
  flying_elbow: 12,
  lunge_punch: 8,
  reverse_punch: 12,
  knife_hand: 9,
  double_punch: 12,
  snap_kick: 8,
  foot_sweep: 9,
  open_slap: 8,
  ear_clap: 10,
  diving_headbutt: 10,
  cartwheel: 10,
  crescent_kick: 11,
  compass_kick: 13,
  handstand_kick: 10,
  low_spin: 8,
  scissor_takedown: 11,
  flip_kick: 12,
  bow_punch: 11,
  cannon_fist: 12,
  tiger_claw: 10,
  crane_beak: 7,
  tiger_palms: 12,
  low_hammer: 9,
  long_hammer: 13,
  shadow_kick: 8,
  tiger_tail: 12,
  lead_hook: 8,
  overhand: 12,
  body_jab: 6,
  liver_shot: 9,
  crane_wing: 8,
  windmill_fist: 11,
  iron_broom: 10,
  butterfly_kick: 12,
  donkey_kick: 13,
  jump_back_kick: 13,
  wheel_kick: 13,
  spin_axe_kick: 14,
  spin_sweep: 10,
  spin_low_kick: 11,
};

/**
 * Computes Combat Points earned when an attack connects.
 * - Blocked strikes yield 1 point of pressure credit.
 * - Auto combos are paid for with Combat Points, so FightSim gives none back for them.
 * - Clean physical hits award base move value plus +3 per combo step beyond the first.
 */
export function pointsForHit(kind: AttackKind, comboCount: number, blocked: boolean): number {
  if (blocked) {
    return 1;
  }
  const base = BASE_HIT_POINTS[kind];
  const comboBonus = Math.max(0, comboCount - 1) * 3;
  return base + comboBonus;
}

/**
 * Combat Points earned by the defender for cleanly blocking an incoming strike.
 */
export function pointsForSuccessfulBlock(): number {
  return 3;
}

/**
 * Combat Points lost when taking unblocked damage.
 */
export function penaltyForDamage(damage: number): number {
  return Math.round(Math.max(0, damage) * 1.2);
}

/**
 * Converts unspent end-of-round Combat Points into allocatable Skill Points.
 */
export function skillPointsFromUnused(points: number): number {
  return Math.floor(Math.max(0, points) / POINTS_PER_SKILL_POINT);
}
