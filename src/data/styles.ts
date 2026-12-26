import type { AttackKind, FightingStyle, GrappleMove, RightStickSector } from '../types';

/** Everything a strike press can ask for. Each style decides which strike comes out. */
export type StrikeSlot = RightStickSector | 'air_punch' | 'air_kick';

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
} & ({ strike: RightStickSector; crouch?: boolean; then?: readonly RightStickSector[] } | { grappleTaps: number });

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
  antiAir: RightStickSector;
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
  /** Share of kicks into a held block that are caught and thrown. */
  kickCatchChance: number;
  strikes: Readonly<Record<StrikeSlot, AttackKind>>;
  /** What the same press gives when it comes straight after the strike on the left. */
  followUps: Readonly<Partial<Record<AttackKind, AttackKind>>>;
  /**
   * Quick kicks, from low to high, that keep the front leg up. Pressing the same spot again plays
   * the next one, and any other kick can follow without putting the foot down.
   */
  raisedLeg?: readonly AttackKind[];
  surprises: readonly SurpriseStrike[];
  /** Grapple moves for one, two and three taps, or a clinch that one tap starts. */
  grapples: readonly [GrappleMove, GrappleMove, GrappleMove] | 'clinch';
  autoCombo: AutoComboSpec;
  ai: AiPlan;
}

/** Plain strikes any style falls back on. A replacement must attack at the same height. */
const BASIC_STRIKES: Readonly<Record<StrikeSlot, AttackKind>> = {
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
  air_punch: 'air_punch',
  air_kick: 'air_kick',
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
  air_punch: 'Air punch',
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
};

export const GRAPPLE_NAMES: Readonly<Record<GrappleMove, string>> = {
  headbutt: 'Headbutt',
  knee: 'Knee',
  flip: 'Flip',
  clinch_knee: 'Clinch knee',
  clinch_elbow: 'Clinch elbow',
  clinch_dump: 'Clinch dump',
  shove: 'Shove away',
  roll_throw: 'Roll throw',
  ground_pound: 'Ground and pound',
  catch_throw: 'Catch and throw',
};

/** The order of the picker. The first one is where new players start. */
export const STYLE_IDS: readonly FightingStyle[] = ['street', 'muay_thai', 'taekwondo'];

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
    surprises: [],
    grapples: ['headbutt', 'knee', 'flip'],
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
        { weight: 34, cooldownMs: 520, strike: 'straight_punch', then: ['straight_punch'] },
        { weight: 18, cooldownMs: 640, strike: 'hook' },
        { weight: 14, cooldownMs: 740, strike: 'uppercut' },
        { weight: 10, cooldownMs: 560, strike: 'body_shot' },
        { weight: 9, cooldownMs: 600, strike: 'stomp' },
        { weight: 9, cooldownMs: 680, strike: 'low_sweep', crouch: true },
        { weight: 6, cooldownMs: 900, grappleTaps: 1 },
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
      air_punch: 'flying_knee',
      air_kick: 'flying_knee',
    },
    followUps: { jab: 'cross' },
    surprises: [
      { replaces: ['jab', 'cross', 'chopping_elbow'], strike: 'spinning_elbow', chance: 0.12, withinPx: 64 },
    ],
    grapples: 'clinch',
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
        { weight: 9, cooldownMs: 590, strike: 'elbow' },
        { weight: 13, cooldownMs: 570, strike: 'body_shot' },
        { weight: 16, cooldownMs: 550, strike: 'leg_kick' },
        { weight: 10, cooldownMs: 590, strike: 'lower_kick' },
        { weight: 24, cooldownMs: 790, grappleTaps: 1 },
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
    kickDamage: 0.9,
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
      air_punch: 'air_kick',
      air_kick: 'tornado_kick',
    },
    followUps: {},
    raisedLeg: ['cut_kick', 'quick_kick', 'quick_high_kick'],
    surprises: [{ replaces: ['quick_kick'], strike: 'double_round_kick', chance: 0.08 }],
    grapples: ['shove', 'knee', 'flip'],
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
        { weight: 8, cooldownMs: 600, strike: 'body_shot' },
        { weight: 14, cooldownMs: 600, strike: 'leg_kick', then: ['leg_kick', 'leg_kick'] },
        { weight: 6, cooldownMs: 900, grappleTaps: 1 },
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
};

/** A style's moves in the order they sit on the right stick, for the menu. */
export function describeMoves(style: FightingStyle): { label: string; moves: string }[] {
  const { strikes, followUps, raisedLeg, surprises, grapples, autoCombo } = STYLES[style];
  const list = (slots: readonly StrikeSlot[]): string => {
    const names = slots.map((slot) => {
      const next = followUps[strikes[slot]];
      return STRIKE_NAMES[strikes[slot]] + (next ? ` (again: ${STRIKE_NAMES[next]})` : '');
    });
    return [...new Set(names)].join(', ');
  };
  const lines = [
    {
      label: 'Hits, top to bottom',
      moves: list(['uppercut', 'hook', 'elbow', 'straight_punch', 'body_shot', 'low_punch']),
    },
    {
      label: 'Kicks, top to bottom',
      moves: list(['high_kick', 'higher_kick', 'straight_kick', 'lower_kick', 'leg_kick', 'stomp']),
    },
    { label: 'In the air', moves: list(['air_punch', 'air_kick']) },
    grapples === 'clinch'
      ? { label: 'Grab and hold on', moves: 'Kick for knees, hit for elbows, tap again to dump' }
      : { label: 'Grab, 1 to 3 taps', moves: grapples.map((move) => GRAPPLE_NAMES[move]).join(', ') },
    {
      label: 'Auto combo, hold up',
      moves: autoCombo.moves.map((kind) => STRIKE_NAMES[kind]).join(', '),
    },
  ];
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
