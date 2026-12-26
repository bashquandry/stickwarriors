import type {
  AvatarAppearance,
  GameMode,
  GrappleMove,
  SkillStats,
} from '../types';

export const MAX_STAT = 10;
export const SPECIAL_COST = 100;
export const MAX_COMBAT_POINTS = 300;
export const POINTS_PER_SKILL_POINT = 25;

export const STAT_EFFECTS = {
  speed: {
    moveMultPerPt: 0.04,
    recoveryReductionPerPt: 0.03,
  },
  strength: {
    damageMultPerPt: 0.06,
  },
  endurance: {
    maxHpPerPt: 12,
    damageResistPerPt: 0.03,
    staminaRegenMultPerPt: 0.05,
  },
  intuition: {
    autoBlockChancePerPt: 0.045,
  },
} as const;

/**
 * Share of a hit's damage that still gets through a block.
 * Manual blocking must always beat Intuition's automatic block.
 */
export const BLOCK_DAMAGE_TAKEN = {
  manual: 0.1,
  auto: 0.3,
} as const;

/**
 * A perfect block is a manual block raised just before the hit lands.
 * It takes no damage and staggers the attacker long enough for a counterattack.
 */
/** Extra damage taken by a fighter who has been pulled or turned off balance. */
export const OFF_BALANCE_DAMAGE = 1.25;

export const PERFECT_BLOCK = {
  windowMs: 150,
  /** Minimum time between block presses that can be perfect, so tapping block isn't rewarded. */
  retryMs: 400,
  staggerMs: 420,
  combatPoints: 8,
} as const;

/** Catching a kick while blocking, and throwing the kicker back. Each style has its own chance. */
export const KICK_CATCH = {
  /** Distance the kicker is held at before the throw. */
  holdGapPx: 80,
  /** Share of the time before landing spent holding the foot. The rest is the throw. */
  holdShare: 0.42,
  throwDistancePx: 190,
  throwHeightPx: 44,
} as const;

/** Attack power left while the matching limb is hurt: a limp for kicks, a numb arm for punches. */
export const HURT_LIMB_DAMAGE = 0.7;

/** Starting health for every fighter, before Endurance. */
export const BASE_MAX_HP = 200;

export const GRAPPLE = {
  /** How close two fighters must be, center to center. */
  rangePx: 84,
  holdGapPx: 54,
  /** How long the hold waits for another tap before choosing a move. */
  tapWindowMs: 240,
  /** A tap this soon before getting into range still grabs. */
  earlyTapMs: 160,
  /** After a grapple lands, how long that fighter can't be grabbed again. */
  regrabDelayMs: 1100,
  throwDistancePx: 84,
  throwHeightPx: 92,
  /** How far in front a clinch dump lands, and how high it goes. */
  dumpDistancePx: 104,
  dumpHeightPx: 30,
  /** Longest that holding the button keeps an opponent in the clinch. */
  maxClinchMs: 1000,
  /** How long a roll made while holding grapple is remembered, if the fighter is still busy. */
  rollMemoryMs: 200,
  rollThrowDistancePx: 142,
  rollThrowHeightPx: 80,
  /** How far the thrower rolls back during a roll throw. */
  rollBackPx: 46,
  /** How close a stunned opponent on the ground must be for a ground and pound. */
  poundRangePx: 116,
  poundMountMs: 220,
} as const;

/** The hold that Muay Thai fighters keep, landing knees and elbows until the opponent breaks free. */
export const CLINCH = {
  gapPx: 62,
  gripMs: 1700,
  /** How much sooner each of the held fighter's presses breaks the grip. */
  strugglePressMs: 130,
  /** Shortest hold before a dump, so the opponent sees it coming. */
  dumpAfterMs: 300,
  breakPushSpeed: 300,
  /** How long the fighter who lost the grip is open. */
  breakStaggerMs: 220,
} as const;

export interface GrappleMoveSpec {
  /** Progression tier that will unlock the move. Every move is available for now, for testing. */
  tier: number;
  /** Damage of each hit. */
  damage: number;
  stunDamage: number;
  knockbackX: number;
  knockbackY: number;
  hitstunMs: number;
  /** How long the opponent lies stunned on the ground, open to a ground and pound. */
  floorStunMs?: number;
  /** Hits landed before the final one, for moves that hit more than once. */
  earlyStrikesAtMs?: readonly number[];
  /** Time from the start of the move to the final hit, then to the attacker being free again. */
  strikeAtMs: number;
  durationMs: number;
  /** Limb that weakens the move when hurt. */
  limb: 'arm' | 'leg' | null;
  combatPoints: number;
  knocksDown?: boolean;
  /** Sends the opponent through the air and slams them down. */
  isThrow?: boolean;
  callout: string;
}

export const GRAPPLE_MOVES: Record<GrappleMove, GrappleMoveSpec> = {
  headbutt: {
    tier: 1,
    damage: 10,
    stunDamage: 24,
    knockbackX: 640,
    knockbackY: 0,
    hitstunMs: 330,
    strikeAtMs: 130,
    durationMs: 360,
    limb: null,
    combatPoints: 8,
    callout: 'BONK!',
  },
  knee: {
    tier: 1,
    damage: 14,
    stunDamage: 20,
    knockbackX: 720,
    knockbackY: 0,
    hitstunMs: 380,
    strikeAtMs: 170,
    durationMs: 430,
    limb: 'leg',
    combatPoints: 10,
    callout: 'OOF!',
  },
  flip: {
    tier: 3,
    damage: 20,
    stunDamage: 0,
    knockbackX: 110,
    knockbackY: -170,
    hitstunMs: 760,
    floorStunMs: 2000,
    strikeAtMs: 460,
    durationMs: 680,
    limb: 'arm',
    combatPoints: 13,
    knocksDown: true,
    isThrow: true,
    callout: 'SLAM!',
  },
  clinch_knee: {
    tier: 1,
    damage: 8,
    stunDamage: 0,
    knockbackX: 0,
    knockbackY: 0,
    hitstunMs: 0,
    strikeAtMs: 150,
    durationMs: 330,
    limb: 'leg',
    combatPoints: 4,
    callout: 'KNEE!',
  },
  clinch_elbow: {
    tier: 1,
    damage: 6,
    stunDamage: 0,
    knockbackX: 0,
    knockbackY: 0,
    hitstunMs: 0,
    strikeAtMs: 95,
    durationMs: 240,
    limb: 'arm',
    combatPoints: 3,
    callout: 'ELBOW!',
  },
  clinch_dump: {
    tier: 3,
    damage: 14,
    stunDamage: 0,
    knockbackX: 90,
    knockbackY: -140,
    hitstunMs: 760,
    floorStunMs: 1700,
    strikeAtMs: 470,
    durationMs: 680,
    limb: 'arm',
    combatPoints: 13,
    knocksDown: true,
    isThrow: true,
    callout: 'DUMPED!',
  },
  shove: {
    tier: 1,
    damage: 4,
    stunDamage: 8,
    knockbackX: 980,
    knockbackY: 0,
    hitstunMs: 360,
    strikeAtMs: 110,
    durationMs: 280,
    limb: null,
    combatPoints: 4,
    callout: 'BACK OFF!',
  },
  roll_throw: {
    tier: 2,
    damage: 18,
    stunDamage: 0,
    knockbackX: 60,
    knockbackY: -150,
    hitstunMs: 760,
    floorStunMs: 2000,
    strikeAtMs: 500,
    durationMs: 720,
    limb: 'leg',
    combatPoints: 12,
    knocksDown: true,
    isThrow: true,
    callout: 'ROLL THROW!',
  },
  ground_pound: {
    tier: 2,
    damage: 6,
    stunDamage: 0,
    knockbackX: 40,
    knockbackY: -80,
    hitstunMs: 700,
    earlyStrikesAtMs: [330, 490, 650],
    strikeAtMs: 890,
    durationMs: 1230,
    limb: 'arm',
    combatPoints: 4,
    knocksDown: true,
    callout: 'POW!',
  },
  catch_throw: {
    tier: 1,
    damage: 10,
    stunDamage: 0,
    knockbackX: 120,
    knockbackY: -120,
    hitstunMs: 700,
    strikeAtMs: 560,
    durationMs: 760,
    limb: 'arm',
    combatPoints: 10,
    knocksDown: true,
    isThrow: true,
    callout: 'THROWN!',
  },
};

export type EnemyRankId = 'grunt' | 'minion' | 'warrior' | 'elite';

export interface EnemyRankSpec {
  id: EnemyRankId;
  label: string;
  hpMultiplier: number;
  skillScale: number;
  skillMatchBonus: number;
  maxPerRound: number | null;
  summary: string;
}

export const ENEMY_RANKS: Record<EnemyRankId, EnemyRankSpec> = {
  grunt: {
    id: 'grunt',
    label: 'Grunt',
    hpMultiplier: 0.65,
    skillScale: 0.35,
    skillMatchBonus: 0,
    maxPerRound: null,
    summary: 'Low-durability street fodder with basic swings and minimal guard discipline.',
  },
  minion: {
    id: 'minion',
    label: 'Minion',
    hpMultiplier: 0.85,
    skillScale: 0.6,
    skillMatchBonus: 0,
    maxPerRound: null,
    summary: 'Pack skirmishers capable of light chains and reactive mid-guarding.',
  },
  warrior: {
    id: 'warrior',
    label: 'Warrior',
    hpMultiplier: 1.0,
    skillScale: 0.9,
    skillMatchBonus: 0,
    maxPerRound: null,
    summary: 'Trained combatants matching standard arena fighter baselines.',
  },
  elite: {
    id: 'elite',
    label: 'Elite',
    hpMultiplier: 1.25,
    skillScale: 1.0,
    skillMatchBonus: 0.10,
    maxPerRound: 1,
    summary: 'Apex enforcer matching player skill investment +10% bonus; max 1 per round.',
  },
};

export interface GameModeSpec {
  id: GameMode;
  title: string;
  subtitle: string;
  playableInTestLevel: boolean;
  summary: string;
}

export const GAME_MODES: Record<GameMode, GameModeSpec> = {
  arena: {
    id: 'arena',
    title: 'Arena Mode',
    subtitle: '1v1 Sparring & Build Lab',
    playableInTestLevel: true,
    summary:
      'Playable 1v1 duel sandbox featuring persistent 4-stat skill progression, auto combos, and destructible stage structures.',
  },
  horde: {
    id: 'horde',
    title: 'Horde Mode',
    subtitle: 'Wave Survival & Build Breaks',
    playableInTestLevel: true,
    summary:
      'Endless waves of Grunts, Minions, Warriors and Elites, with a break every few waves to spend earned Skill Points.',
  },
  online: {
    id: 'online',
    title: 'Online 1v1',
    subtitle: 'Best of Three Against a Friend',
    playableInTestLevel: true,
    summary:
      'Two players join the same match with a short code. Both fight without Skills or stored Specials.',
  },
};

export interface AvatarSwatch {
  id: string;
  label: string;
  inkColor: number;
  accentColor: number;
  cssColor: string;
}

export const AVATAR_SWATCHES: ReadonlyArray<AvatarSwatch> = [
  {
    id: 'blue_pen',
    label: 'Blue Pen',
    inkColor: 0x172554,
    accentColor: 0x2563eb,
    cssColor: '#2563eb',
  },
  {
    id: 'red_pen',
    label: 'Red Pen',
    inkColor: 0x7f1d1d,
    accentColor: 0xdc2626,
    cssColor: '#dc2626',
  },
  {
    id: 'graphite',
    label: 'Graphite',
    inkColor: 0x27272a,
    accentColor: 0x52525b,
    cssColor: '#52525b',
  },
  {
    id: 'emerald_marker',
    label: 'Emerald Marker',
    inkColor: 0x064e3b,
    accentColor: 0x059669,
    cssColor: '#059669',
  },
  {
    id: 'black_ink',
    label: 'Black Ink',
    inkColor: 0x111827,
    accentColor: 0x374151,
    cssColor: '#111827',
  },
];

export function defaultAppearance(): AvatarAppearance {
  return {
    inkColor: 0x172554,
    accentColor: 0x2563eb,
    headSolid: false,
    headAccessory: 'headband',
    hasArmor: false,
  };
}

export function emptyStats(): SkillStats {
  return {
    speed: 0,
    strength: 0,
    endurance: 0,
    intuition: 0,
  };
}
