import type {
  AvatarAppearance,
  GameMode,
  GrappleMove,
  GroundMove,
  SkillStats,
  Stumble,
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
 * How long a manual block holds up. Each blocked hit wears the guard down by `hitCost` plus the
 * hit's damage, and it comes back after a pause. These numbers are first guesses.
 */
export const GUARD = {
  max: 100,
  hitCost: 6,
  /** Below this, more and more damage gets through, up to `weakDamageTaken`. */
  weakBelow: 50,
  /** No more than an automatic block lets through, so blocking by hand is never worse. */
  weakDamageTaken: BLOCK_DAMAGE_TAKEN.auto,
  /** How long a fighter is wide open once the guard breaks. */
  breakOpenMs: 700,
  /** What the guard restarts at after breaking, so blocking works again but doesn't last. */
  afterBreak: 40,
  recoverDelayMs: 900,
  recoverPerSec: 26,
  /** Slower while still blocking, so hiding behind a block forever doesn't work. */
  recoverPerSecBlocking: 10,
} as const;

/** Extra damage taken by a fighter who has been pulled or turned off balance. */
export const OFF_BALANCE_DAMAGE = 1.25;

/**
 * A perfect block is a manual block pressed while the attack is being thrown. It grabs the leg or arm
 * and takes the attacker to the ground. A block that was already up is just a block.
 */
export const PERFECT_BLOCK = {
  /** Counts this long before the hit, even if the attack hadn't started yet. Quick jabs need it. */
  windowMs: 150,
  /** For slow or flying attacks it counts from the start of the swing, but no longer than this. */
  maxWindowMs: 400,
  /** Minimum time between block presses that can be perfect, so tapping block isn't rewarded. */
  retryMs: 400,
  combatPoints: 8,
  /** Boxers can't throw anyone. Theirs leaves the puncher off balance for this long instead. */
  boxingOpenMs: 520,
} as const;

/** Catching a kick with a block, and throwing the kicker back. */
export const KICK_CATCH = {
  /** Distance the kicker is held at before the throw. */
  holdGapPx: 80,
  /** Share of the time before landing spent holding the foot. The rest is the throw. */
  holdShare: 0.42,
  throwDistancePx: 190,
  throwHeightPx: 44,
} as const;

/** Catching a punching arm with a block, and pulling the puncher down over it. */
export const ARM_DRAG = {
  /** Share of the time before landing spent stretching the arm out. The rest is the fall. */
  holdShare: 0.36,
  landDistancePx: 88,
  heightPx: 26,
} as const;

/** Attack power left while the matching limb is hurt: a limp for kicks, a numb arm for punches. */
export const HURT_LIMB_DAMAGE = 0.7;

/** Starting health for every fighter, before Endurance. */
export const BASE_MAX_HP = 200;

export const GRAPPLE = {
  /** How close two fighters must be, center to center. */
  rangePx: 84,
  /** A tap this soon before getting into range still grabs. */
  earlyTapMs: 160,
  /** After a grapple lands, how long that fighter can't be grabbed again. */
  regrabDelayMs: 1100,
  /** A tap during a throw still follows them down, for this long. */
  followDownMs: 450,
  /** How close a stunned opponent on the ground must be for a ground and pound. */
  poundRangePx: 116,
} as const;

/**
 * The hold that every grapple starts with. High and middle attacks mostly keep it, and low ones end
 * it. How long a grip lasts depends on the style.
 */
export const HOLD = {
  gapPx: 62,
  /** How much sooner each of the held fighter's presses breaks the grip. */
  strugglePressMs: 130,
  /** Shortest hold before a throw or trip, so the opponent sees it coming. */
  throwAfterMs: 260,
  breakPushSpeed: 300,
  /** How long the fighter who lost the grip is open. */
  breakStaggerMs: 220,
} as const;

/** How long the attacker takes to get into place for each ground move. */
export const GROUND_APPROACH_MS: Readonly<Record<GroundMove, number>> = {
  ground_pound: 220,
  down_punch: 220,
  head_smash: 220,
  ground_stomp: 320,
};

/** Ground moves every style can do. Each grab picks at random from these and the style's own. */
export const SHARED_GROUND_MOVES: readonly GroundMove[] = ['head_smash', 'ground_stomp'];

export function isGroundMove(move: GrappleMove | null): move is GroundMove {
  return move !== null && move in GROUND_APPROACH_MS;
}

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
  /** Goes back to the hold afterwards, so another move can follow. */
  keepsHold?: boolean;
  /** Leaves the opponent off balance. */
  stumble?: Stumble;
  callout: string;
}

export const GRAPPLE_MOVES: Record<GrappleMove, GrappleMoveSpec> = {
  headbutt: {
    tier: 1,
    damage: 9,
    stunDamage: 0,
    knockbackX: 0,
    knockbackY: 0,
    hitstunMs: 0,
    strikeAtMs: 170,
    durationMs: 380,
    limb: null,
    combatPoints: 5,
    keepsHold: true,
    callout: 'BONK!',
  },
  gut_punch: {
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
    keepsHold: true,
    callout: 'OOF!',
  },
  palm_strike: {
    tier: 1,
    damage: 8,
    stunDamage: 0,
    knockbackX: 0,
    knockbackY: 0,
    hitstunMs: 0,
    strikeAtMs: 130,
    durationMs: 310,
    limb: 'arm',
    combatPoints: 4,
    keepsHold: true,
    callout: 'PALM!',
  },
  elbow_spike: {
    tier: 1,
    damage: 9,
    stunDamage: 0,
    knockbackX: 0,
    knockbackY: 0,
    hitstunMs: 0,
    strikeAtMs: 185,
    durationMs: 390,
    limb: 'arm',
    combatPoints: 5,
    keepsHold: true,
    callout: 'SPIKE!',
  },
  face_knee: {
    tier: 1,
    damage: 11,
    stunDamage: 0,
    knockbackX: 0,
    knockbackY: 0,
    hitstunMs: 0,
    strikeAtMs: 230,
    durationMs: 460,
    limb: 'leg',
    combatPoints: 6,
    keepsHold: true,
    callout: 'CRUNCH!',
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
  suplex: {
    tier: 3,
    damage: 20,
    stunDamage: 0,
    knockbackX: 80,
    knockbackY: -150,
    hitstunMs: 760,
    floorStunMs: 2000,
    strikeAtMs: 460,
    durationMs: 760,
    limb: 'arm',
    combatPoints: 13,
    knocksDown: true,
    isThrow: true,
    callout: 'SUPLEX!',
  },
  hip_throw: {
    tier: 3,
    damage: 20,
    stunDamage: 0,
    knockbackX: 70,
    knockbackY: -140,
    hitstunMs: 760,
    floorStunMs: 2000,
    strikeAtMs: 460,
    durationMs: 680,
    limb: 'arm',
    combatPoints: 13,
    knocksDown: true,
    isThrow: true,
    callout: 'HIP THROW!',
  },
  pull_trip: {
    tier: 3,
    damage: 20,
    stunDamage: 0,
    knockbackX: 90,
    knockbackY: -90,
    hitstunMs: 760,
    floorStunMs: 2000,
    strikeAtMs: 460,
    durationMs: 680,
    limb: 'leg',
    combatPoints: 13,
    knocksDown: true,
    isThrow: true,
    callout: 'FACE PLANT!',
  },
  leg_throw: {
    tier: 3,
    damage: 18,
    stunDamage: 0,
    knockbackX: 60,
    knockbackY: -140,
    hitstunMs: 760,
    floorStunMs: 2000,
    strikeAtMs: 500,
    durationMs: 780,
    limb: 'leg',
    combatPoints: 13,
    knocksDown: true,
    isThrow: true,
    callout: 'LEG THROW!',
  },
  wrist_throw: {
    tier: 3,
    damage: 14,
    stunDamage: 0,
    knockbackX: 50,
    knockbackY: -140,
    hitstunMs: 760,
    floorStunMs: 1700,
    strikeAtMs: 470,
    durationMs: 680,
    limb: 'arm',
    combatPoints: 13,
    knocksDown: true,
    isThrow: true,
    callout: 'TWISTED!',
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
    keepsHold: true,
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
    keepsHold: true,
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
  chin_kick: {
    tier: 2,
    damage: 13,
    stunDamage: 34,
    knockbackX: 420,
    knockbackY: -230,
    hitstunMs: 460,
    strikeAtMs: 210,
    durationMs: 470,
    limb: 'leg',
    combatPoints: 9,
    callout: 'CHIN KICK!',
  },
  spin_pull: {
    tier: 1,
    damage: 4,
    stunDamage: 8,
    knockbackX: 120,
    knockbackY: 0,
    hitstunMs: 620,
    strikeAtMs: 190,
    durationMs: 330,
    limb: 'arm',
    combatPoints: 5,
    stumble: 'turned',
    callout: 'SPUN AROUND!',
  },
  trip: {
    tier: 2,
    damage: 10,
    stunDamage: 0,
    knockbackX: 40,
    knockbackY: -110,
    hitstunMs: 700,
    floorStunMs: 1300,
    strikeAtMs: 330,
    durationMs: 540,
    limb: 'leg',
    combatPoints: 9,
    knocksDown: true,
    isThrow: true,
    callout: 'TRIPPED!',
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
    damage: 5,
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
  down_punch: {
    tier: 2,
    damage: 17,
    stunDamage: 0,
    knockbackX: 40,
    knockbackY: -80,
    hitstunMs: 700,
    strikeAtMs: 520,
    durationMs: 820,
    limb: 'arm',
    combatPoints: 12,
    knocksDown: true,
    callout: 'FINISHED!',
  },
  head_smash: {
    tier: 2,
    damage: 7,
    stunDamage: 0,
    knockbackX: 40,
    knockbackY: -80,
    hitstunMs: 700,
    earlyStrikesAtMs: [420, 680],
    strikeAtMs: 960,
    durationMs: 1290,
    limb: 'arm',
    combatPoints: 5,
    knocksDown: true,
    callout: 'SMASHED!',
  },
  ground_stomp: {
    tier: 2,
    damage: 18,
    stunDamage: 0,
    knockbackX: 40,
    knockbackY: -80,
    hitstunMs: 700,
    strikeAtMs: 640,
    durationMs: 940,
    limb: 'leg',
    combatPoints: 12,
    knocksDown: true,
    callout: 'STOMPED!',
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
  arm_drag: {
    tier: 1,
    damage: 10,
    stunDamage: 0,
    knockbackX: 60,
    knockbackY: -90,
    hitstunMs: 700,
    strikeAtMs: 500,
    durationMs: 700,
    limb: 'arm',
    combatPoints: 10,
    knocksDown: true,
    isThrow: true,
    callout: 'PULLED DOWN!',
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
  boxing: {
    id: 'boxing',
    title: 'Boxing',
    subtitle: 'Punches Only, in a Ring',
    playableInTestLevel: true,
    summary:
      'Best of three against one rival. Both wear gloves and can only punch, block, duck and slip.',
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
