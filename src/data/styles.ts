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
} & ({ strike: RightStickSector; crouch?: boolean; followUp?: boolean } | { grappleTaps: number });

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
  surprises: readonly SurpriseStrike[];
  /** Grapple moves for one, two and three taps. */
  grapples: readonly [GrappleMove, GrappleMove, GrappleMove];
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
  jump_spin_kick: 'Jumping spin kick',
  back_kick: 'Back kick',
  hook_kick: 'Spinning hook kick',
};

export const GRAPPLE_NAMES: Readonly<Record<GrappleMove, string>> = {
  headbutt: 'Headbutt',
  knee: 'Knee',
  flip: 'Flip',
  triple_knee: 'Three knees',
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
        { weight: 34, cooldownMs: 520, strike: 'straight_punch', followUp: true },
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
      'Elbows, knees and the clinch, with low kicks that leave a long limp. Hits hard, but walks slowly.',
    walkSpeed: 0.86,
    punchDamage: 1,
    kickDamage: 1.1,
    punchStun: 1,
    limpMs: 6500,
    kickCatchChance: 0.15,
    strikes: {
      ...BASIC_STRIKES,
      uppercut: 'rising_elbow',
      straight_kick: 'teep',
      air_kick: 'flying_knee',
    },
    followUps: { jab: 'cross' },
    surprises: [
      { replaces: ['jab', 'cross', 'hook', 'elbow'], strike: 'spinning_elbow', chance: 0.12, withinPx: 64 },
    ],
    grapples: ['knee', 'triple_knee', 'clinch_dump'],
    autoCombo: {
      name: 'Low Kick Combo',
      moves: ['jab', 'cross', 'leg_kick'],
      finisherDamage: 18,
      callout: 'CHOPPED DOWN!',
    },
    ai: {
      spacingPx: -18,
      closeRangePx: 82,
      midRangePx: 124,
      midChance: 0.05,
      close: [
        { weight: 20, cooldownMs: 520, strike: 'elbow' },
        { weight: 14, cooldownMs: 700, strike: 'uppercut' },
        { weight: 16, cooldownMs: 540, strike: 'straight_punch', followUp: true },
        { weight: 22, cooldownMs: 580, strike: 'leg_kick' },
        { weight: 10, cooldownMs: 640, strike: 'lower_kick' },
        { weight: 10, cooldownMs: 900, grappleTaps: 1 },
        { weight: 6, cooldownMs: 1000, grappleTaps: 2 },
        { weight: 2, cooldownMs: 1100, grappleTaps: 3 },
      ],
      mid: [
        { weight: 45, cooldownMs: 620, strike: 'straight_kick' },
        { weight: 25, cooldownMs: 580, strike: 'leg_kick' },
        { weight: 20, cooldownMs: 620, strike: 'lower_kick' },
        { weight: 10, cooldownMs: 760, strike: 'high_kick' },
      ],
      antiAir: 'uppercut',
    },
  },
  taekwondo: {
    id: 'taekwondo',
    label: 'Taekwondo',
    summary:
      'Fast, long kicks from far away, with axe kicks and spins. Weak hands, so don’t let anyone get close.',
    walkSpeed: 1.08,
    punchDamage: 0.75,
    kickDamage: 0.95,
    punchStun: 0.8,
    limpMs: 4200,
    kickCatchChance: 0.05,
    strikes: {
      ...BASIC_STRIKES,
      high_kick: 'roundhouse_kick',
      higher_kick: 'axe_kick',
      lower_kick: 'side_kick',
      leg_kick: 'cut_kick',
      air_kick: 'jump_spin_kick',
    },
    followUps: { jab: 'cross', front_kick: 'double_round_kick' },
    surprises: [
      { replaces: ['front_kick', 'side_kick'], strike: 'back_kick', chance: 0.14 },
      { replaces: ['roundhouse_kick', 'axe_kick'], strike: 'hook_kick', chance: 0.14 },
    ],
    grapples: ['shove', 'knee', 'flip'],
    autoCombo: {
      name: 'Double Kick Combo',
      moves: ['front_kick', 'double_round_kick'],
      finisherDamage: 17,
      callout: 'DOUBLE KICK!',
    },
    ai: {
      spacingPx: 22,
      closeRangePx: 72,
      midRangePx: 134,
      midChance: 0.12,
      close: [
        { weight: 34, cooldownMs: 700, grappleTaps: 1 },
        { weight: 26, cooldownMs: 560, strike: 'leg_kick' },
        { weight: 16, cooldownMs: 540, strike: 'straight_punch', followUp: true },
        { weight: 14, cooldownMs: 640, strike: 'straight_kick' },
        { weight: 10, cooldownMs: 700, strike: 'low_sweep', crouch: true },
      ],
      mid: [
        { weight: 32, cooldownMs: 670, strike: 'straight_kick', followUp: true },
        { weight: 20, cooldownMs: 770, strike: 'lower_kick' },
        { weight: 20, cooldownMs: 830, strike: 'high_kick' },
        { weight: 14, cooldownMs: 890, strike: 'higher_kick' },
        { weight: 14, cooldownMs: 650, strike: 'leg_kick' },
      ],
      antiAir: 'high_kick',
    },
  },
};

/** A style's moves in the order they sit on the right stick, for the menu. */
export function describeMoves(style: FightingStyle): { label: string; moves: string }[] {
  const { strikes, followUps, surprises, grapples, autoCombo } = STYLES[style];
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
    { label: 'Grab, 1 to 3 taps', moves: grapples.map((move) => GRAPPLE_NAMES[move]).join(', ') },
    {
      label: 'Auto combo, hold up',
      moves: autoCombo.moves.map((kind) => STRIKE_NAMES[kind]).join(', '),
    },
  ];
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
