import type {
  AimSpot,
  AttackKind,
  FightingStyle,
  GrappleMove,
  LearnableMove,
  MoveLock,
  SkillStat,
  SkillStats,
} from '../types';
import { GRAPPLE_NAMES, STRIKE_NAMES, STYLES, type StrikeSlot } from './styles';

/*
 * Zones, points, power and the order moves are learned in. Stefan set the structure.
 * The values marked GUESSED are starting points to tune by playing.
 */

export const FIGHTS_PER_ZONE = 5;
/** Won fights that clear a zone. */
export const WINS_TO_PASS = 3;
/**
 * True: power bars start empty every time a zone is fought, so replays pay in full up to MAX_POWER.
 * False: a zone fought again only fills the slots left empty in it. (Waiting for Stefan to settle it)
 */
export const REPLAYS_PAY_IN_FULL = true;

export const POINTS = {
  /**
   * Points that fill one slot of any bar. This is the setting that speeds ranking up for testing:
   * 1 is eight times as fast. Adding ?points=1 to the game's address does the same. (GUESSED)
   */
  perSlot: 8,
  /** For each different move landed clean in a round. */
  perMove: 1,
  /** For the set of moves learned last, which are worth more while they are new. (GUESSED) */
  perNewMove: 2,
  /** Training pays this share of what a fight would. (GUESSED) */
  trainingShare: 1 / 3,
} as const;

/** Slots in each power bar. This is the most a power can grow in one go at a zone. */
export const BAR_SLOTS = 10;
/** Slots in the skill bar. Each full one teaches a set of moves. It keeps its place between zones. */
export const SKILL_SLOTS = 10;
export const MAX_PLUSES = 5;
export const MAX_POWER = BAR_SLOTS * MAX_PLUSES;
/** How far into each plus the first step is felt. The second is the plus itself. */
export const FIRST_STEP_AT = 7;

/**
 * What each plus adds, in the points that STAT_EFFECTS describes, and the share of it that comes
 * at the first step. Each plus adds a little less than the one before. (GUESSED, then tested with
 * computer players so that no power is the only one worth having)
 */
export const PLUS_GAINS: Readonly<Record<SkillStat, readonly number[]>> = {
  speed: [3.75, 3, 2.5, 2, 1.75],
  strength: [3, 2.4, 1.8, 1.5, 1.3],
  endurance: [1.5, 1.2, 1, 0.8, 0.7],
  intuition: [3, 2.4, 2, 1.7, 1.5],
};
const FIRST_STEP_SHARE = 0.45;

/** Turns slots filled over the whole game into the Skill points a fighter fights with. */
export function powerToStat(stat: SkillStat, slots: number): number {
  const pluses = Math.min(MAX_PLUSES, Math.floor(slots / BAR_SLOTS));
  const gains = PLUS_GAINS[stat];
  const full = gains.slice(0, pluses).reduce((sum, gain) => sum + gain, 0);
  const isHalfway = pluses < MAX_PLUSES && slots % BAR_SLOTS >= FIRST_STEP_AT;
  return full + (isHalfway ? gains[pluses] * FIRST_STEP_SHARE : 0);
}

export function powersToStats(powers: SkillStats): SkillStats {
  return {
    speed: powerToStat('speed', powers.speed),
    strength: powerToStat('strength', powers.strength),
    endurance: powerToStat('endurance', powers.endurance),
    intuition: powerToStat('intuition', powers.intuition),
  };
}

interface StyleCareer {
  /** In the order they are learned. Only Street Fighting's are settled. The rest are placeholders. */
  sets: readonly (readonly LearnableMove[])[];
  /** Plainer strikes some spots give until their own is learned. Other spots use the nearest one. */
  basics?: Readonly<Partial<Record<StrikeSlot, AttackKind>>>;
}

const AIR_MOVES = ['air_kick', 'flying_spin_kick', 'heel_drop', 'hammer_fist', 'dive_punch'] as const;

export const STYLE_CAREERS: Readonly<Record<Exclude<FightingStyle, 'boxing'>, StyleCareer>> = {
  street: {
    sets: [
      // Kicks
      ['lower_kick', 'high_kick'],
      // Low attacks
      ['slide_attack', 'low_sweep'],
      // Holds
      ['suplex', 'knee', 'trip'],
      // Air attacks
      AIR_MOVES,
      // Defense
      ['perfect_block', 'roll', 'backflip'],
    ],
  },
  muay_thai: {
    sets: [
      // Shin kicks
      ['shin_high', 'shin_body'],
      // Elbows and knees
      ['rising_elbow', 'chopping_elbow', 'long_knee'],
      // Takedowns
      ['face_knee', 'clinch_dump', 'trip', 'low_sweep', 'slide_attack'],
      // Air attacks
      ['flying_knee', 'flying_elbow', 'flying_spin_kick', 'heel_drop', 'dive_punch'],
      // Defense
      ['spinning_elbow', 'perfect_block', 'roll', 'backflip'],
    ],
    basics: { high_kick: 'high_kick', higher_kick: 'high_kick' },
  },
  taekwondo: {
    sets: [
      // Big kicks
      ['axe_kick', 'back_kick'],
      // Turning
      ['hook_kick', 'shoulder_push', 'body_punch'],
      // Takedowns
      ['chin_kick', 'pull_trip', 'roll_throw', 'low_sweep', 'slide_attack'],
      // Air attacks
      ['tornado_kick', 'heel_drop', 'hammer_fist', 'dive_punch'],
      // Defense
      ['double_round_kick', 'perfect_block', 'roll', 'backflip'],
    ],
    basics: { high_kick: 'high_kick', higher_kick: 'high_kick' },
  },
  karate: {
    sets: [
      // Long kicks
      ['side_kick', 'roundhouse_kick'],
      // One clean punch
      ['reverse_punch', 'spinning_backhand', 'double_punch'],
      // Timing
      ['perfect_block', 'foot_sweep', 'low_sweep', 'slide_attack'],
      // Throws
      ['hip_throw', 'knee', 'trip', 'roll', 'backflip'],
      // Air attacks
      AIR_MOVES,
    ],
    basics: { high_kick: 'high_kick', higher_kick: 'high_kick', leg_kick: 'leg_kick', stomp: 'leg_kick' },
  },
  capoeira: {
    sets: [
      // Big spins
      ['cartwheel', 'compass_kick'],
      // Tumbling
      ['roll', 'backflip', 'ear_clap'],
      // Takedowns
      ['scissor_takedown', 'leg_throw', 'chin_kick', 'trip'],
      // Air attacks
      ['flip_kick', 'air_kick', 'heel_drop', 'hammer_fist', 'dive_punch'],
      // Low game
      ['perfect_block', 'low_sweep', 'slide_attack'],
    ],
  },
  kung_fu: {
    sets: [
      // Crane
      ['crane_beak', 'crane_wing', 'tiger_palms'],
      // Long arms
      ['windmill_fist', 'cannon_fist'],
      // Low stance
      ['tiger_tail', 'iron_broom', 'low_sweep', 'slide_attack'],
      // Takedowns
      ['wrist_throw', 'knee', 'trip', 'butterfly_kick', 'air_kick'],
      // Defense
      ['perfect_block', 'roll', 'backflip', 'heel_drop', 'hammer_fist', 'dive_punch'],
    ],
  },
};

/** Every style teaches the same number of sets, one for each full skill bar. */
export const SETS_PER_STYLE = 5;

/** The career of a style, or Street Fighting's for boxing, which is its training. */
export function styleCareer(style: FightingStyle): StyleCareer {
  return STYLE_CAREERS[style === 'boxing' ? 'street' : style];
}

/** A fighter's level in a style: 1 for a beginner, and one more for each set of moves. */
export function styleLevel(learned: number): number {
  return 1 + learned;
}

/** What a fighter can't do yet, after learning `learned` sets. Training opens the combination kicks. */
export function lockedMoves(style: FightingStyle, learned: number, isTrained: boolean): ReadonlySet<MoveLock> {
  if (style === 'boxing') {
    return new Set();
  }
  return new Set<MoveLock>([
    ...styleCareer(style).sets.slice(learned).flat(),
    ...(isTrained ? [] : (['combo_kicks'] as const)),
  ]);
}

const DEFENSE_NAMES = { perfect_block: 'Perfect block', roll: 'Roll', backflip: 'Backflip' } as const;

export function moveName(move: LearnableMove): string {
  return (
    { ...STRIKE_NAMES, ...DEFENSE_NAMES }[move as AttackKind | keyof typeof DEFENSE_NAMES] ??
    GRAPPLE_NAMES[move as GrappleMove]
  );
}

/**
 * How much of a skill slot counts toward opponents' power, next to a power slot. Counting none would
 * make learning moves free, and counting all would punish it. (GUESSED)
 */
export const SKILL_SLOT_POWER = 0.2;

/** One of a zone's fights. */
export interface FightPlan {
  opponents: number;
  /** The opponents' power next to the player's, where 1 is the same. */
  power: number;
  /** How well they fight, where 1 is the free 1v1 rival. */
  skill: number;
  /** Share of a normal fighter's health. */
  health: number;
  /** Sets of moves they know, next to the player's. */
  learnedOffset: number;
}

/** (GUESSED, then tested with computer players) */
const FIGHT_PLANS: readonly FightPlan[] = [
  { opponents: 1, power: 0.8, skill: 0.75, health: 1, learnedOffset: -1 },
  { opponents: 1, power: 0.9, skill: 0.8, health: 1, learnedOffset: 0 },
  { opponents: 2, power: 0.7, skill: 0.8, health: 0.35, learnedOffset: -1 },
  { opponents: 1, power: 1, skill: 0.88, health: 1, learnedOffset: 0 },
  { opponents: 1, power: 1.1, skill: 0.95, health: 1, learnedOffset: 1 },
];
/** Opponents fight this much less well for each time in a row a zone was failed, so nobody gets stuck. (GUESSED) */
const EASIER_PER_FAILURE = 0.06;
const EASIEST = 0.24;
const THREE_AT_ONCE: FightPlan = { opponents: 3, power: 0.6, skill: 0.7, health: 0.25, learnedOffset: -1 };
/** Street fights turn into three against one once zones have been cleared this many times. */
const THREE_AFTER_CLEARS = 3;

export const TRAINING_PARTNER: FightPlan = { opponents: 1, power: 0.8, skill: 0.8, health: 1, learnedOffset: 0 };
/** The rival in the free 1v1, Boxing and Training modes. */
export const FREE_RIVAL: FightPlan = { opponents: 1, power: 1, skill: 1, health: 1, learnedOffset: 0 };

/**
 * @param clears How many times the player has cleared a zone, counting replays.
 * @param failures How many times in a row this zone was failed before this try.
 */
export function fightPlan(clears: number, fight: number, style: FightingStyle, failures = 0): FightPlan {
  const usual = FIGHT_PLANS[fight - 1];
  const plan = usual.opponents > 1 && style === 'street' && clears >= THREE_AFTER_CLEARS ? THREE_AT_ONCE : usual;
  return { ...plan, skill: plan.skill - Math.min(EASIEST, failures * EASIER_PER_FAILURE) };
}

const HIT_SLOTS: readonly StrikeSlot[] = ['uppercut', 'hook', 'elbow', 'straight_punch', 'body_shot', 'low_punch'];
const KICK_SLOTS: readonly StrikeSlot[] = [
  'high_kick', 'higher_kick', 'straight_kick', 'lower_kick', 'leg_kick', 'low_sweep', 'stomp',
];
/** Every style can do its flying punch from the start. */
const AIR_SLOTS: readonly StrikeSlot[] = ['air_hit_mid'];

/** The strike a spot gives a fighter who hasn't learned everything: the nearest one they have. */
export function knownStrike(style: FightingStyle, slot: StrikeSlot, locked: ReadonlySet<MoveLock>): AttackKind {
  const { strikes } = STYLES[style];
  if (!locked.has(strikes[slot])) {
    return strikes[slot];
  }
  const basic = styleCareer(style).basics?.[slot];
  if (basic && !locked.has(basic)) {
    return basic;
  }
  const row = [HIT_SLOTS, KICK_SLOTS].find((slots) => slots.includes(slot)) ?? AIR_SLOTS;
  const from = row.indexOf(slot);
  const nearest = row
    .filter((other) => !locked.has(strikes[other]))
    .sort((a, b) => Math.abs(row.indexOf(a) - from) - Math.abs(row.indexOf(b) - from))[0];
  return strikes[nearest];
}

/** The same for a hold, where the middle choices are always known. */
export function knownGrapple(style: FightingStyle, spot: AimSpot, locked: ReadonlySet<MoveLock>): GrappleMove {
  const { grapples } = STYLES[style];
  return locked.has(grapples[spot]) ? grapples[spot.startsWith('hit') ? 'hit_mid' : 'kick_mid'] : grapples[spot];
}

const SLOT_PRESSES: Readonly<Record<StrikeSlot, string>> = {
  uppercut: 'Hit, at the top',
  hook: 'Hit, high',
  elbow: 'Hit, above the middle',
  straight_punch: 'Hit, middle',
  body_shot: 'Hit, low',
  low_punch: 'Hit, at the bottom',
  high_kick: 'Kick, at the top',
  higher_kick: 'Kick, high',
  straight_kick: 'Kick, middle',
  lower_kick: 'Kick, below the middle',
  leg_kick: 'Kick, low',
  stomp: 'Kick, at the bottom',
  low_sweep: 'Duck, then kick',
  air_hit_high: 'In the air: hit, high',
  air_hit_mid: 'In the air: hit, middle',
  air_hit_low: 'In the air: hit, low',
  air_kick_high: 'In the air: kick, high',
  air_kick_mid: 'In the air: kick, middle',
  air_kick_low: 'In the air: kick, low',
};
const SPOT_PRESSES: Readonly<Record<AimSpot, string>> = {
  hit_high: 'While holding: hit, high',
  hit_mid: 'While holding: hit, middle',
  hit_low: 'While holding: hit, low',
  kick_high: 'While holding: kick, high',
  kick_mid: 'While holding: kick, middle',
  kick_low: 'While holding: kick, low',
};
const OTHER_PRESSES: Readonly<Partial<Record<LearnableMove, string>>> = {
  slide_attack: 'Left stick down and forward',
  roll: 'Left stick down and back',
  backflip: 'Jump back',
  perfect_block: 'Block just as they strike',
};

/** What to press for a move, in the style that teaches it. */
export function howTo(style: FightingStyle, move: LearnableMove): string {
  const { strikes, grapples, followUps } = STYLES[style];
  const slot = (Object.keys(SLOT_PRESSES) as StrikeSlot[]).find((id) => strikes[id] === move);
  const spot = (Object.keys(SPOT_PRESSES) as AimSpot[]).find((id) => grapples[id] === move);
  const before = (Object.keys(followUps) as AttackKind[]).find((kind) => followUps[kind] === move);
  return (
    (slot && SLOT_PRESSES[slot]) ??
    (spot && SPOT_PRESSES[spot]) ??
    OTHER_PRESSES[move] ??
    (before ? `${STRIKE_NAMES[before]}, then the same again` : 'Comes out now and then')
  );
}
