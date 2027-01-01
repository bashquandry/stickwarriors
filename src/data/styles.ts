import type { AimSpot, AttackKind, FightingStyle, GrappleMove, RightStickSector } from '../types';

/** The strikes thrown from the ground. A low_kick press becomes one of these. */
export type GroundSlot = Exclude<RightStickSector, 'low_kick'>;

/** Everything a strike press can ask for. Each style decides which strike comes out. */
export type StrikeSlot = GroundSlot | `air_${AimSpot}`;

/** A flashier strike that sometimes replaces one of a style's usual ones. */
export interface SurpriseStrike {
  replaces: readonly AttackKind[];
  strike: AttackKind;
  /** From 0 (never) to 1 (always). */
  chance: number;
  /** Only used when the opponent is at least this close, center to center. */
  withinPx?: number;
}

export interface AutoComboSpec {
  name: string;
  moves: readonly AttackKind[];
  /** Damage of the very last hit, in place of that move's usual damage. */
  finisherDamage: number;
  /** Shown over the last hit. */
  callout: string;
}

/** Something a computer opponent might do next, picked more often the higher its weight. */
export type AiOption = {
  weight: number;
  cooldownMs: number;
} & ({ strike: GroundSlot; crouch?: boolean; then?: readonly GroundSlot[] } | { grab: true });

export interface AiPlan {
  /** Added to the distance it likes to fight at. */
  spacingPx: number;
  /** Used up close, and just outside that. */
  closeRangePx: number;
  midRangePx: number;
  /** Chance on each step to strike from mid range, instead of moving in first. */
  midChance: number;
  close: readonly AiOption[];
  mid: readonly AiOption[];
  antiAir: GroundSlot;
}

export interface StyleSpec {
  id: FightingStyle;
  label: string;
  /** What the picker says about it. */
  summary: string;
  /** Multipliers on what every fighter shares. */
  walkSpeed: number;
  punchDamage: number;
  kickDamage: number;
  punchStun: number;
  /** How long a leg hit makes the opponent limp. */
  limpMs: number;
  /** Share of kicks into a held block that computer opponents catch. Players time the block instead. */
  kickCatchChance: number;
  strikes: Readonly<Record<StrikeSlot, AttackKind>>;
  /** What the same press gives when it comes straight after the strike on the left. */
  followUps: Readonly<Partial<Record<AttackKind, AttackKind>>>;
  /**
   * The bigger kick that comes out when a hit is followed straight away by a kick at the same height:
   * left then right on the stick. Left out for a style without kicks.
   */
  comboKicks?: Readonly<Record<'high' | 'mid' | 'low', AttackKind>>;
  /** Dodges by leaning out of the way instead of stepping, which stays close enough to hit back. */
  slips?: boolean;
  /**
   * Quick kicks, from low to high, that keep the front leg up. Pressing the same spot again plays
   * the next one, and any other kick can follow without putting the foot down.
   */
  raisedLeg?: readonly AttackKind[];
  /**
   * Moves that build momentum. Each one that follows a different one comes out sooner and hits
   * harder.
   */
  flowMoves?: readonly AttackKind[];
  /** With this much momentum the stance sinks, and light hits can't move or interrupt it. */
  rootsAtMomentum?: number;
  /** Arms so hard that blocking a punch hurts the arm that threw it, and blocking keeps momentum. */
  hasIronArms?: boolean;
  /**
   * Fights with nothing but punches, feet on the floor. Every kick press throws a punch, jumps and
   * rolls become slips, and grabs do nothing.
   */
  fistsOnly?: boolean;
  surprises: readonly SurpriseStrike[];
  /** What each choice does while holding an opponent. */
  grapples: Readonly<Record<AimSpot, GrappleMove>>;
  /** How long a hold lasts, if the opponent does nothing to break it. */
  gripMs: number;
  /** The style's own move on an opponent lying stunned, picked as often as each shared one. */
  groundMove: 'ground_pound' | 'down_punch';
  /** A takedown from a perfect block leaves them lying stunned this long, open to the ground move. */
  takedownStunMs?: number;
  autoCombo: AutoComboSpec;
  ai: AiPlan;
}

/** Plain strikes any style falls back on. A replacement must attack at the same height. */
export const BASIC_STRIKES: Readonly<Record<StrikeSlot, AttackKind>> = {
  uppercut: 'uppercut',
  hook: 'hook',
  elbow: 'elbow',
  straight_punch: 'jab',
  body_shot: 'body_shot',
  low_punch: 'low_punch',
  high_kick: 'high_kick',
  higher_kick: 'higher_kick',
  straight_kick: 'front_kick',
  lower_kick: 'lower_kick',
  leg_kick: 'leg_kick',
  low_sweep: 'low_sweep',
  stomp: 'stomp',
  air_hit_high: 'hammer_fist',
  air_hit_mid: 'air_punch',
  air_hit_low: 'dive_punch',
  air_kick_high: 'flying_spin_kick',
  air_kick_mid: 'air_kick',
  air_kick_low: 'heel_drop',
};

/** What each strike is called in the menu. */
export const STRIKE_NAMES: Readonly<Record<AttackKind, string>> = {
  jab: 'Jab',
  cross: 'Cross',
  hook: 'Hook',
  elbow: 'Elbow',
  uppercut: 'Uppercut',
  body_shot: 'Body shot',
  low_punch: 'Low hit',
  air_punch: 'Flying punch',
  spinning_backhand: 'Spinning backhand',
  spinning_elbow: 'Spinning elbow',
  front_kick: 'Push kick',
  high_kick: 'High kick',
  higher_kick: 'Higher kick',
  lower_kick: 'Rib kick',
  leg_kick: 'Leg kick',
  low_sweep: 'Sweep',
  stomp: 'Stomp',
  side_kick: 'Side kick',
  roundhouse_kick: 'Roundhouse',
  air_kick: 'Flying kick',
  slide_attack: 'Slide',
  haymaker: 'Haymaker',
  rising_elbow: 'Rising elbow',
  teep: 'Teep',
  flying_knee: 'Flying knee',
  double_round_kick: 'Double round kick',
  axe_kick: 'Axe kick',
  cut_kick: 'Cut kick',
  tornado_kick: 'Tornado kick',
  back_kick: 'Back kick',
  hook_kick: 'Spinning hook kick',
  two_hand_push: 'Two-handed push',
  quick_push: 'Quick push',
  shoulder_push: 'Turning push',
  arm_pull: 'Arm pull',
  body_punch: 'Body punch',
  quick_kick: 'Quick kick',
  quick_high_kick: 'Quick high kick',
  slicing_elbow: 'Slicing elbow',
  chopping_elbow: 'Chopping elbow',
  long_knee: 'Long knee',
  shin_high: 'High shin kick',
  shin_body: 'Rib shin kick',
  shin_low: 'Low shin kick',
  flying_spin_kick: 'Flying spin kick',
  heel_drop: 'Heel drop',
  hammer_fist: 'Hammer fist',
  dive_punch: 'Diving punch',
  flying_elbow: 'Flying elbow',
  lunge_punch: 'Lunge punch',
  reverse_punch: 'Reverse punch',
  knife_hand: 'Knife hand',
  double_punch: 'Double punch',
  snap_kick: 'Snap kick',
  foot_sweep: 'Foot sweep',
  open_slap: 'Open-hand slap',
  ear_clap: 'Ear clap',
  diving_headbutt: 'Diving headbutt',
  cartwheel: 'Cartwheel',
  crescent_kick: 'Crescent kick',
  compass_kick: 'Compass kick',
  handstand_kick: 'Handstand kick',
  low_spin: 'Low spin',
  scissor_takedown: 'Scissor takedown',
  flip_kick: 'Flip kick',
  bow_punch: 'Bow stance punch',
  cannon_fist: 'Cannon fist',
  tiger_claw: 'Tiger claw',
  crane_beak: 'Crane beak',
  tiger_palms: 'Double tiger palms',
  low_hammer: 'Stamping fist',
  long_hammer: 'Long-arm hammer',
  shadow_kick: 'No-shadow kick',
  tiger_tail: 'Tiger tail kick',
  lead_hook: 'Lead hook',
  overhand: 'Overhand',
  body_jab: 'Body jab',
  liver_shot: 'Liver shot',
  crane_wing: 'Crane wing',
  windmill_fist: 'Windmill fist',
  iron_broom: 'Iron broom sweep',
  butterfly_kick: 'Butterfly kick',
  donkey_kick: 'Donkey kick',
  jump_back_kick: 'Jumping back kick',
  wheel_kick: 'Wheel kick',
  spin_axe_kick: 'Spinning axe kick',
  spin_sweep: 'Spinning sweep',
  spin_low_kick: 'Spinning low kick',
};

export const GRAPPLE_NAMES: Readonly<Record<GrappleMove, string>> = {
  headbutt: 'Headbutt',
  gut_punch: 'Gut punch',
  palm_strike: 'Palm strike',
  clinch_elbow: 'Elbow',
  elbow_spike: 'Elbow spike',
  clinch_knee: 'Knee',
  face_knee: 'Knee to the face',
  knee: 'Big knee',
  chin_kick: 'Chin kick',
  shove: 'Shove away',
  spin_pull: 'Spin around',
  trip: 'Trip',
  suplex: 'Suplex',
  hip_throw: 'Hip throw',
  pull_trip: 'Pull and trip',
  leg_throw: 'Leg throw',
  wrist_throw: 'Wrist throw',
  clinch_dump: 'Dump',
  roll_throw: 'Roll throw',
  ground_pound: 'Ground and pound',
  down_punch: 'Punch down',
  head_smash: 'Head smash',
  ground_stomp: 'Stomp on them',
  catch_throw: 'Catch and throw',
  arm_drag: 'Pull down by the arm',
};

/** The order of the picker. The first one is where new players start. */
export const STYLE_IDS: readonly FightingStyle[] = ['street', 'muay_thai', 'taekwondo', 'karate', 'capoeira', 'kung_fu'];

/** Every style that wins are counted for. Boxing has its own mode, so the picker leaves it out. */
export const RECORDED_STYLE_IDS: readonly FightingStyle[] = [...STYLE_IDS, 'boxing'];

/**
 * What makes each style its own. The numbers here, and the plans for computer opponents, are
 * first guesses to be tuned by playing.
 */
export const STYLES: Readonly<Record<FightingStyle, StyleSpec>> = {
  street: {
    id: 'street',
    label: 'Street Fighting',
    summary:
      'Rough punches up close that leave opponents dizzy. Hooks, uppercuts, stomps and headbutts.',
    walkSpeed: 1,
    punchDamage: 1,
    kickDamage: 1,
    punchStun: 1.25,
    limpMs: 4200,
    kickCatchChance: 0.05,
    strikes: { ...BASIC_STRIKES, higher_kick: 'high_kick' },
    followUps: { jab: 'cross' },
    slips: true,
    comboKicks: { high: 'hook_kick', mid: 'donkey_kick', low: 'spin_sweep' },
    surprises: [],
    grapples: {
      hit_high: 'headbutt',
      hit_mid: 'gut_punch',
      hit_low: 'suplex',
      kick_high: 'knee',
      kick_mid: 'clinch_knee',
      kick_low: 'trip',
    },
    gripMs: 1300,
    groundMove: 'ground_pound',
    autoCombo: {
      name: 'Haymaker Combo',
      moves: ['jab', 'cross', 'hook', 'haymaker'],
      finisherDamage: 14,
      callout: 'HAYMAKER!',
    },
    ai: {
      spacingPx: -18,
      closeRangePx: 86,
      midRangePx: 120,
      midChance: 0.03,
      close: [
        { weight: 34, cooldownMs: 620, strike: 'straight_punch', then: ['straight_punch'] },
        { weight: 18, cooldownMs: 880, strike: 'hook', then: ['higher_kick'] },
        { weight: 14, cooldownMs: 740, strike: 'uppercut' },
        { weight: 10, cooldownMs: 840, strike: 'body_shot', then: ['leg_kick'] },
        { weight: 12, cooldownMs: 900, strike: 'elbow', then: ['straight_kick'] },
        { weight: 9, cooldownMs: 600, strike: 'stomp' },
        { weight: 9, cooldownMs: 680, strike: 'low_sweep', crouch: true },
        { weight: 10, cooldownMs: 900, grab: true },
      ],
      mid: [
        { weight: 60, cooldownMs: 580, strike: 'straight_kick' },
        { weight: 20, cooldownMs: 700, strike: 'high_kick' },
        { weight: 20, cooldownMs: 680, strike: 'low_sweep', crouch: true },
      ],
      antiAir: 'uppercut',
    },
  },
  muay_thai: {
    id: 'muay_thai',
    label: 'Muay Thai',
    summary:
      'Slow and heavy. Swing shin kicks that hurt through a block, cut in with elbows, then lock on and don’t let go.',
    walkSpeed: 0.88,
    punchDamage: 1.1,
    kickDamage: 1.15,
    punchStun: 1,
    limpMs: 6500,
    kickCatchChance: 0.15,
    strikes: {
      ...BASIC_STRIKES,
      uppercut: 'rising_elbow',
      hook: 'slicing_elbow',
      elbow: 'chopping_elbow',
      body_shot: 'long_knee',
      high_kick: 'shin_high',
      higher_kick: 'shin_high',
      straight_kick: 'teep',
      lower_kick: 'shin_body',
      leg_kick: 'shin_low',
      stomp: 'shin_low',
      air_hit_high: 'flying_elbow',
      air_kick_mid: 'flying_knee',
    },
    followUps: { jab: 'cross' },
    slips: true,
    comboKicks: { high: 'wheel_kick', mid: 'back_kick', low: 'spin_low_kick' },
    surprises: [
      { replaces: ['jab', 'cross', 'chopping_elbow'], strike: 'spinning_elbow', chance: 0.12, withinPx: 64 },
    ],
    grapples: {
      hit_high: 'clinch_elbow',
      hit_mid: 'elbow_spike',
      hit_low: 'clinch_dump',
      kick_high: 'face_knee',
      kick_mid: 'clinch_knee',
      kick_low: 'trip',
    },
    gripMs: 1700,
    groundMove: 'ground_pound',
    autoCombo: {
      name: 'Low Kick Combo',
      moves: ['jab', 'cross', 'slicing_elbow', 'shin_low'],
      finisherDamage: 12,
      callout: 'CHOPPED DOWN!',
    },
    ai: {
      spacingPx: -18,
      closeRangePx: 82,
      midRangePx: 124,
      midChance: 0.05,
      close: [
        { weight: 14, cooldownMs: 450, strike: 'straight_punch', then: ['hook'] },
        { weight: 14, cooldownMs: 470, strike: 'hook', then: ['uppercut'] },
        { weight: 9, cooldownMs: 590, strike: 'elbow', then: ['straight_kick'] },
        { weight: 13, cooldownMs: 570, strike: 'body_shot', then: ['leg_kick'] },
        { weight: 16, cooldownMs: 550, strike: 'leg_kick' },
        { weight: 10, cooldownMs: 590, strike: 'lower_kick' },
        { weight: 24, cooldownMs: 790, grab: true },
      ],
      mid: [
        { weight: 28, cooldownMs: 590, strike: 'straight_kick' },
        { weight: 22, cooldownMs: 550, strike: 'leg_kick' },
        { weight: 22, cooldownMs: 610, strike: 'lower_kick' },
        { weight: 12, cooldownMs: 710, strike: 'high_kick' },
        { weight: 16, cooldownMs: 570, strike: 'body_shot' },
      ],
      antiAir: 'uppercut',
    },
  },
  taekwondo: {
    id: 'taekwondo',
    label: 'Taekwondo',
    summary:
      'Almost all legs. Push or pull opponents off balance, then kick again and again without putting your foot down.',
    walkSpeed: 1.08,
    punchDamage: 1,
    kickDamage: 0.95,
    punchStun: 0.8,
    limpMs: 4200,
    kickCatchChance: 0.05,
    strikes: {
      ...BASIC_STRIKES,
      uppercut: 'shoulder_push',
      hook: 'arm_pull',
      elbow: 'quick_push',
      straight_punch: 'two_hand_push',
      body_shot: 'body_punch',
      low_punch: 'cut_kick',
      high_kick: 'hook_kick',
      higher_kick: 'axe_kick',
      straight_kick: 'quick_kick',
      lower_kick: 'back_kick',
      leg_kick: 'cut_kick',
      stomp: 'cut_kick',
      air_kick_high: 'tornado_kick',
    },
    followUps: {},
    raisedLeg: ['cut_kick', 'quick_kick', 'quick_high_kick'],
    comboKicks: { high: 'spin_axe_kick', mid: 'jump_back_kick', low: 'spin_low_kick' },
    surprises: [{ replaces: ['quick_kick'], strike: 'double_round_kick', chance: 0.08 }],
    grapples: {
      hit_high: 'spin_pull',
      hit_mid: 'shove',
      hit_low: 'pull_trip',
      kick_high: 'chin_kick',
      kick_mid: 'clinch_knee',
      kick_low: 'roll_throw',
    },
    gripMs: 1200,
    groundMove: 'ground_pound',
    autoCombo: {
      name: 'Tornado Combo',
      moves: ['quick_kick', 'quick_high_kick', 'cut_kick', 'tornado_kick'],
      finisherDamage: 17,
      callout: 'TORNADO KICK!',
    },
    ai: {
      spacingPx: 4,
      closeRangePx: 86,
      midRangePx: 130,
      midChance: 0.05,
      close: [
        { weight: 24, cooldownMs: 640, strike: 'straight_punch', then: ['straight_kick'] },
        { weight: 24, cooldownMs: 700, strike: 'hook', then: ['lower_kick'] },
        { weight: 14, cooldownMs: 560, strike: 'elbow', then: ['leg_kick', 'leg_kick'] },
        { weight: 10, cooldownMs: 700, strike: 'uppercut', then: ['high_kick'] },
        { weight: 8, cooldownMs: 600, strike: 'body_shot', then: ['leg_kick'] },
        { weight: 14, cooldownMs: 600, strike: 'leg_kick', then: ['leg_kick', 'leg_kick'] },
        { weight: 16, cooldownMs: 860, grab: true },
      ],
      mid: [
        { weight: 40, cooldownMs: 640, strike: 'straight_kick', then: ['straight_kick', 'straight_kick'] },
        { weight: 18, cooldownMs: 640, strike: 'leg_kick', then: ['leg_kick', 'lower_kick'] },
        { weight: 14, cooldownMs: 780, strike: 'lower_kick' },
        { weight: 14, cooldownMs: 820, strike: 'high_kick' },
        { weight: 14, cooldownMs: 820, strike: 'higher_kick' },
      ],
      antiAir: 'higher_kick',
    },
  },
  karate: {
    id: 'karate',
    label: 'Karate',
    summary:
      'Stand still, then lunge in from far away, land one clean punch and slide back out. A well-timed block leaves them on the ground, open to a punch down.',
    walkSpeed: 0.98,
    punchDamage: 1,
    kickDamage: 1,
    punchStun: 1,
    limpMs: 4200,
    kickCatchChance: 0.08,
    strikes: {
      ...BASIC_STRIKES,
      uppercut: 'double_punch',
      hook: 'knife_hand',
      elbow: 'spinning_backhand',
      straight_punch: 'lunge_punch',
      body_shot: 'reverse_punch',
      high_kick: 'roundhouse_kick',
      higher_kick: 'roundhouse_kick',
      straight_kick: 'snap_kick',
      lower_kick: 'side_kick',
      leg_kick: 'foot_sweep',
      stomp: 'foot_sweep',
    },
    followUps: {},
    slips: true,
    comboKicks: { high: 'hook_kick', mid: 'back_kick', low: 'spin_sweep' },
    surprises: [],
    grapples: {
      hit_high: 'palm_strike',
      hit_mid: 'gut_punch',
      hit_low: 'hip_throw',
      kick_high: 'knee',
      kick_mid: 'clinch_knee',
      kick_low: 'trip',
    },
    gripMs: 1200,
    groundMove: 'down_punch',
    takedownStunMs: 1500,
    autoCombo: {
      name: 'One Point Combo',
      moves: ['lunge_punch', 'knife_hand', 'snap_kick', 'reverse_punch'],
      finisherDamage: 12,
      callout: 'IPPON!',
    },
    ai: {
      spacingPx: 28,
      closeRangePx: 92,
      midRangePx: 215,
      midChance: 0.045,
      close: [
        { weight: 18, cooldownMs: 600, strike: 'hook', then: ['body_shot'] },
        { weight: 17, cooldownMs: 740, strike: 'body_shot' },
        { weight: 12, cooldownMs: 680, strike: 'uppercut' },
        { weight: 10, cooldownMs: 660, strike: 'elbow', then: ['straight_kick'] },
        { weight: 16, cooldownMs: 640, strike: 'straight_kick', then: ['hook'] },
        { weight: 14, cooldownMs: 700, strike: 'leg_kick' },
        { weight: 13, cooldownMs: 780, grab: true },
      ],
      mid: [
        { weight: 60, cooldownMs: 740, strike: 'straight_punch' },
        { weight: 14, cooldownMs: 680, strike: 'lower_kick' },
        { weight: 14, cooldownMs: 780, strike: 'high_kick' },
      ],
      antiAir: 'uppercut',
    },
  },
  capoeira: {
    id: 'capoeira',
    label: 'Capoeira',
    summary:
      'Never stands still. Flow from one spinning kick into a different one to go faster and hit harder, and cartwheel past attacks.',
    walkSpeed: 1.04,
    punchDamage: 1,
    kickDamage: 0.8,
    punchStun: 1,
    limpMs: 4200,
    kickCatchChance: 0.02,
    strikes: {
      ...BASIC_STRIKES,
      uppercut: 'ear_clap',
      hook: 'open_slap',
      straight_punch: 'diving_headbutt',
      body_shot: 'cartwheel',
      low_punch: 'low_spin',
      high_kick: 'crescent_kick',
      higher_kick: 'compass_kick',
      straight_kick: 'handstand_kick',
      lower_kick: 'front_kick',
      leg_kick: 'low_spin',
      stomp: 'scissor_takedown',
      air_kick_high: 'flip_kick',
    },
    followUps: {},
    flowMoves: ['low_spin', 'handstand_kick', 'crescent_kick', 'compass_kick', 'cartwheel', 'flip_kick', 'wheel_kick', 'donkey_kick', 'spin_sweep'],
    slips: true,
    comboKicks: { high: 'wheel_kick', mid: 'donkey_kick', low: 'spin_sweep' },
    surprises: [],
    grapples: {
      hit_high: 'headbutt',
      hit_mid: 'shove',
      hit_low: 'leg_throw',
      kick_high: 'chin_kick',
      kick_mid: 'clinch_knee',
      kick_low: 'trip',
    },
    gripMs: 1100,
    groundMove: 'ground_pound',
    autoCombo: {
      name: 'Whirlwind Combo',
      moves: ['handstand_kick', 'low_spin', 'crescent_kick', 'compass_kick'],
      finisherDamage: 16,
      callout: 'WHIRLWIND!',
    },
    ai: {
      spacingPx: 6,
      closeRangePx: 90,
      midRangePx: 130,
      midChance: 0.05,
      close: [
        { weight: 20, cooldownMs: 1090, strike: 'leg_kick', then: ['straight_kick', 'higher_kick'] },
        { weight: 18, cooldownMs: 1110, strike: 'straight_kick', then: ['high_kick', 'leg_kick'] },
        { weight: 14, cooldownMs: 1150, strike: 'body_shot', then: ['higher_kick'] },
        { weight: 12, cooldownMs: 1030, strike: 'hook', then: ['high_kick'] },
        { weight: 9, cooldownMs: 1130, strike: 'uppercut' },
        { weight: 6, cooldownMs: 1030, strike: 'elbow', then: ['straight_kick'] },
        { weight: 9, cooldownMs: 1270, strike: 'stomp' },
        { weight: 10, cooldownMs: 1290, grab: true },
      ],
      mid: [
        { weight: 24, cooldownMs: 1130, strike: 'straight_punch' },
        { weight: 22, cooldownMs: 1170, strike: 'high_kick', then: ['leg_kick', 'higher_kick'] },
        { weight: 16, cooldownMs: 1170, strike: 'lower_kick' },
        { weight: 14, cooldownMs: 1230, strike: 'body_shot', then: ['high_kick'] },
      ],
      antiAir: 'higher_kick',
    },
  },
  kung_fu: {
    id: 'kung_fu',
    label: 'Kung Fu',
    summary:
      'Hung Gar. Pour one strike into a different one. As you flow the stance sinks, and light hits can’t stop you.',
    walkSpeed: 0.98,
    punchDamage: 1,
    kickDamage: 1,
    punchStun: 1.1,
    limpMs: 4200,
    kickCatchChance: 0.05,
    strikes: {
      ...BASIC_STRIKES,
      uppercut: 'cannon_fist',
      hook: 'tiger_claw',
      elbow: 'crane_beak',
      straight_punch: 'bow_punch',
      body_shot: 'tiger_palms',
      low_punch: 'low_hammer',
      high_kick: 'long_hammer',
      higher_kick: 'long_hammer',
      straight_kick: 'front_kick',
      lower_kick: 'tiger_tail',
      leg_kick: 'shadow_kick',
      stomp: 'stomp',
      air_kick_high: 'butterfly_kick',
    },
    followUps: {
      bow_punch: 'tiger_palms',
      crane_beak: 'crane_wing',
      tiger_claw: 'windmill_fist',
      long_hammer: 'windmill_fist',
      cannon_fist: 'long_hammer',
      shadow_kick: 'iron_broom',
    },
    flowMoves: [
      'bow_punch',
      'tiger_palms',
      'crane_beak',
      'crane_wing',
      'tiger_claw',
      'windmill_fist',
      'long_hammer',
      'cannon_fist',
      'low_hammer',
      'shadow_kick',
      'iron_broom',
      'tiger_tail',
      'butterfly_kick',
      'wheel_kick',
      'back_kick',
    ],
    rootsAtMomentum: 2,
    hasIronArms: true,
    comboKicks: { high: 'wheel_kick', mid: 'back_kick', low: 'iron_broom' },
    surprises: [],
    grapples: {
      hit_high: 'palm_strike',
      hit_mid: 'elbow_spike',
      hit_low: 'wrist_throw',
      kick_high: 'knee',
      kick_mid: 'clinch_knee',
      kick_low: 'trip',
    },
    gripMs: 1500,
    groundMove: 'down_punch',
    autoCombo: {
      name: 'Tiger and Crane Combo',
      moves: ['crane_beak', 'crane_wing', 'tiger_claw', 'tiger_palms'],
      finisherDamage: 15,
      callout: 'TIGER PALMS!',
    },
    ai: {
      spacingPx: -10,
      closeRangePx: 88,
      midRangePx: 128,
      midChance: 0.045,
      close: [
        { weight: 22, cooldownMs: 1040, strike: 'elbow', then: ['elbow', 'hook'] },
        { weight: 6, cooldownMs: 1040, strike: 'elbow', then: ['straight_kick', 'hook'] },
        { weight: 18, cooldownMs: 1000, strike: 'leg_kick', then: ['low_punch', 'elbow'] },
        { weight: 15, cooldownMs: 1020, strike: 'hook', then: ['hook', 'body_shot'] },
        { weight: 6, cooldownMs: 1020, strike: 'body_shot' },
        { weight: 10, cooldownMs: 1040, strike: 'uppercut', then: ['uppercut', 'lower_kick'] },
        { weight: 9, cooldownMs: 1000, strike: 'low_punch', then: ['elbow'] },
        { weight: 10, cooldownMs: 1000, strike: 'leg_kick', then: ['leg_kick'] },
        { weight: 10, cooldownMs: 1040, grab: true },
      ],
      mid: [
        { weight: 34, cooldownMs: 1000, strike: 'straight_punch', then: ['elbow', 'elbow'] },
        { weight: 18, cooldownMs: 1020, strike: 'lower_kick' },
        { weight: 16, cooldownMs: 1040, strike: 'high_kick', then: ['high_kick'] },
      ],
      antiAir: 'uppercut',
    },
  },
  boxing: {
    id: 'boxing',
    label: 'Boxing',
    summary: 'Punches only. Quick lead hand on the left, power hand on the right. Slip, then counter.',
    walkSpeed: 0.92,
    punchDamage: 1,
    kickDamage: 1,
    punchStun: 0.85,
    limpMs: 4200,
    kickCatchChance: 0,
    fistsOnly: true,
    slips: true,
    strikes: {
      // The air strikes in here never come out, because boxers don't jump
      ...BASIC_STRIKES,
      uppercut: 'uppercut',
      hook: 'lead_hook',
      elbow: 'jab',
      straight_punch: 'jab',
      body_shot: 'body_jab',
      low_punch: 'liver_shot',
      high_kick: 'overhand',
      higher_kick: 'hook',
      straight_kick: 'cross',
      lower_kick: 'body_shot',
      leg_kick: 'liver_shot',
      low_sweep: 'liver_shot',
      stomp: 'liver_shot',
    },
    followUps: { jab: 'cross' },
    surprises: [],
    // Never used, because boxers can't grab
    grapples: {
      hit_high: 'gut_punch',
      hit_mid: 'gut_punch',
      hit_low: 'shove',
      kick_high: 'gut_punch',
      kick_mid: 'gut_punch',
      kick_low: 'shove',
    },
    gripMs: 0,
    groundMove: 'down_punch',
    autoCombo: {
      name: 'Knockout Combo',
      moves: ['jab', 'cross', 'liver_shot', 'lead_hook', 'uppercut'],
      finisherDamage: 13,
      callout: 'LIGHTS OUT!',
    },
    ai: {
      spacingPx: -14,
      closeRangePx: 86,
      midRangePx: 104,
      midChance: 0.05,
      close: [
        { weight: 26, cooldownMs: 520, strike: 'straight_punch', then: ['straight_kick', 'hook'] },
        { weight: 14, cooldownMs: 600, strike: 'body_shot', then: ['high_kick'] },
        { weight: 14, cooldownMs: 620, strike: 'hook', then: ['lower_kick'] },
        { weight: 12, cooldownMs: 640, strike: 'low_punch', then: ['hook'] },
        { weight: 12, cooldownMs: 660, strike: 'higher_kick' },
        { weight: 10, cooldownMs: 740, strike: 'uppercut' },
        { weight: 8, cooldownMs: 820, strike: 'high_kick' },
      ],
      mid: [
        { weight: 55, cooldownMs: 520, strike: 'straight_punch', then: ['straight_kick'] },
        { weight: 30, cooldownMs: 640, strike: 'straight_kick' },
        { weight: 15, cooldownMs: 820, strike: 'high_kick' },
      ],
      antiAir: 'uppercut',
    },
  },
};

/** A style's moves in the order they sit on the right stick, for the menu. */
export function describeMoves(style: FightingStyle): { label: string; moves: string }[] {
  const { strikes, followUps, comboKicks, slips, raisedLeg, surprises, grapples, autoCombo } = STYLES[style];
  const list = (slots: readonly StrikeSlot[]): string => {
    const names = slots.map((slot) => {
      const next = followUps[strikes[slot]];
      return STRIKE_NAMES[strikes[slot]] + (next ? ` (again: ${STRIKE_NAMES[next]})` : '');
    });
    return [...new Set(names)].join(', ');
  };
  const held = (spots: readonly AimSpot[]): string =>
    spots.map((spot) => GRAPPLE_NAMES[grapples[spot]]).join(', ');
  const lines = [
    {
      label: 'Hits, top to bottom',
      moves: list(['uppercut', 'hook', 'elbow', 'straight_punch', 'body_shot', 'low_punch']),
    },
    {
      label: 'Kicks, top to bottom',
      moves: list(['high_kick', 'higher_kick', 'straight_kick', 'lower_kick', 'leg_kick', 'stomp']),
    },
    { label: 'Air hits: high, middle, low', moves: list(['air_hit_high', 'air_hit_mid', 'air_hit_low']) },
    { label: 'Air kicks: high, middle, low', moves: list(['air_kick_high', 'air_kick_mid', 'air_kick_low']) },
    { label: 'Holding, hit side', moves: held(['hit_high', 'hit_mid', 'hit_low']) },
    { label: 'Holding, kick side', moves: held(['kick_high', 'kick_mid', 'kick_low']) },
    {
      label: 'Auto combo, hold up',
      moves: autoCombo.moves.map((kind) => STRIKE_NAMES[kind]).join(', '),
    },
  ];
  if (comboKicks) {
    lines.splice(2, 0, {
      label: 'Hit, then kick at the same height',
      moves: [comboKicks.high, comboKicks.mid, comboKicks.low].map((kind) => STRIKE_NAMES[kind]).join(', '),
    });
  }
  lines.push({ label: 'Block, then left stick back', moves: slips ? 'Slip' : 'Dodge' });
  if (raisedLeg) {
    lines.splice(2, 0, {
      label: 'Same kick again',
      moves: 'Your foot stays up: low, middle, high',
    });
  }
  if (surprises.length > 0) {
    lines.push({
      label: 'Now and then',
      moves: surprises.map(({ strike }) => STRIKE_NAMES[strike]).join(', '),
    });
  }
  return lines;
}

/** Returns a saved or received style, or the starting one if it isn't valid. */
export function readStyle(value: unknown): FightingStyle {
  return STYLE_IDS.find((id) => id === value) ?? STYLE_IDS[0];
}
