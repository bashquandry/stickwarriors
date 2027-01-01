export type AimZone = 'high' | 'mid' | 'low';

export type AttackKind =
  | 'jab'
  | 'cross'
  | 'hook'
  | 'elbow'
  | 'uppercut'
  | 'body_shot'
  | 'low_punch'
  | 'air_punch'
  | 'spinning_backhand'
  | 'spinning_elbow'
  | 'front_kick'
  | 'high_kick'
  | 'higher_kick'
  | 'lower_kick'
  | 'leg_kick'
  | 'low_sweep'
  | 'stomp'
  | 'side_kick'
  | 'roundhouse_kick'
  | 'air_kick'
  | 'slide_attack'
  | 'haymaker'
  | 'rising_elbow'
  | 'teep'
  | 'flying_knee'
  | 'double_round_kick'
  | 'axe_kick'
  | 'cut_kick'
  | 'tornado_kick'
  | 'back_kick'
  | 'hook_kick'
  | 'two_hand_push'
  | 'quick_push'
  | 'shoulder_push'
  | 'arm_pull'
  | 'body_punch'
  | 'quick_kick'
  | 'quick_high_kick'
  | 'slicing_elbow'
  | 'chopping_elbow'
  | 'long_knee'
  | 'shin_high'
  | 'shin_body'
  | 'shin_low'
  | 'flying_spin_kick'
  | 'heel_drop'
  | 'hammer_fist'
  | 'dive_punch'
  | 'flying_elbow'
  | 'lunge_punch'
  | 'reverse_punch'
  | 'knife_hand'
  | 'double_punch'
  | 'snap_kick'
  | 'foot_sweep'
  | 'open_slap'
  | 'ear_clap'
  | 'diving_headbutt'
  | 'cartwheel'
  | 'crescent_kick'
  | 'compass_kick'
  | 'handstand_kick'
  | 'low_spin'
  | 'scissor_takedown'
  | 'flip_kick'
  | 'bow_punch'
  | 'cannon_fist'
  | 'tiger_claw'
  | 'crane_beak'
  | 'tiger_palms'
  | 'low_hammer'
  | 'long_hammer'
  | 'shadow_kick'
  | 'tiger_tail'
  | 'lead_hook'
  | 'overhand'
  | 'body_jab'
  | 'liver_shot'
  | 'crane_wing'
  | 'windmill_fist'
  | 'iron_broom'
  | 'butterfly_kick'
  | 'donkey_kick'
  | 'jump_back_kick'
  | 'wheel_kick'
  | 'spin_axe_kick'
  | 'spin_sweep'
  | 'spin_low_kick';

/**
 * How a push or pull leaves its target off balance: dragged forward, or turned half around. They
 * can't act until they recover, and the next hit hurts more.
 */
export type Stumble = 'pulled' | 'turned';

export type FighterAction =
  | 'idle'
  | 'walk'
  | 'jump'
  | 'fall'
  | 'backflip'
  | 'roll'
  | 'crouch'
  | 'attack'
  | 'special'
  | 'block'
  | 'dodge'
  | 'hitstun'
  | 'stunned'
  | 'knockdown'
  | 'grapple'
  | 'grabbed'
  | 'ko'
  | 'victory';

/**
 * Close-range moves. Most are chosen while holding an opponent, depending on the style. The last
 * four start in other ways: next to an opponent stunned on the ground, or from a block.
 */
export type GrappleMove =
  | 'headbutt'
  | 'gut_punch'
  | 'palm_strike'
  | 'clinch_elbow'
  | 'elbow_spike'
  | 'clinch_knee'
  | 'face_knee'
  | 'knee'
  | 'chin_kick'
  | 'shove'
  | 'spin_pull'
  | 'trip'
  | 'suplex'
  | 'hip_throw'
  | 'pull_trip'
  | 'leg_throw'
  | 'wrist_throw'
  | 'clinch_dump'
  | 'roll_throw'
  | 'ground_pound'
  | 'down_punch'
  | 'head_smash'
  | 'ground_stomp'
  | 'catch_throw'
  | 'arm_drag';

/** Moves a style teaches as its skill bar fills. */
export type LearnableMove = AttackKind | GrappleMove | 'perfect_block' | 'roll' | 'backflip';

/** Something a fighter can't do yet. Training, not skill, opens the combination kicks. */
export type MoveLock = LearnableMove | 'combo_kicks';

/** Moves done to an opponent lying stunned on the ground. */
export type GroundMove = Extract<
  GrappleMove,
  'ground_pound' | 'down_punch' | 'head_smash' | 'ground_stomp'
>;

/** The six choices in a hold, and in the air: high, middle or low, on the hit side or kick side. */
export type AimSpot = 'hit_high' | 'hit_mid' | 'hit_low' | 'kick_high' | 'kick_mid' | 'kick_low';

export type RightStickSector =
  | 'uppercut'
  | 'hook'
  | 'elbow'
  | 'straight_punch'
  | 'body_shot'
  | 'low_punch'
  | 'high_kick'
  | 'higher_kick'
  | 'straight_kick'
  | 'lower_kick'
  | 'leg_kick'
  | 'low_sweep'
  | 'stomp'
  /** The style's own low kick, even while ducking, or a sweep in a style without one. */
  | 'low_kick';

export type FightingStyle = 'street' | 'muay_thai' | 'taekwondo' | 'karate' | 'capoeira' | 'kung_fu' | 'boxing';
/** 'career' is the levels. 'training' and 'arena' are free play. */
export type GameMode = 'career' | 'arena' | 'boxing' | 'training' | 'horde' | 'online';
export type SkillStat = 'speed' | 'strength' | 'endurance' | 'intuition';

export interface SkillStats {
  speed: number;
  strength: number;
  endurance: number;
  intuition: number;
}

export type HeadAccessory = 'none' | 'headband' | 'cap' | 'helmet';

export interface AvatarAppearance {
  inkColor: number;
  accentColor: number;
  headSolid: boolean;
  headAccessory: HeadAccessory;
  hasArmor: boolean;
}

export type HobbleKind = 'limp' | 'arm_hurt' | 'slow_react';

export interface ActiveHobbles {
  limpMs: number;
  armHurtMs: number;
  slowReactMs: number;
}

export type ItemKind = 'special_charge' | 'speed_boost';

export interface ItemSpawn {
  x: number;
  y: number;
  kind: ItemKind;
}

export interface InputState {
  moveX: number;
  aimY: number;
  jumpJustPressed: boolean;
  crouchHeld: boolean;
  punchJustPressed: boolean;
  kickJustPressed: boolean;
  dodgeJustPressed: boolean;
  specialJustPressed: boolean;
  blockHeld: boolean;
  rightStickAttack?: RightStickSector | null;
  downDiagonalJustPressed?: boolean;
  specialHoldProgress?: number;
  grabJustPressed?: boolean;
}

export interface StageConfig {
  worldLeft: number;
  worldRight: number;
  groundY: number;
}

export interface AttackBox {
  x: number;
  y: number;
  width: number;
  height: number;
  damage: number;
  knockbackX: number;
  knockbackY: number;
  hitstunMs: number;
  aimZone: AimZone;
  kind: AttackKind;
  hobble?: HobbleKind;
  /** How long the hobble lasts, when it isn't the usual time. */
  hobbleMs?: number;
  stunDamage?: number;
  knocksDown?: boolean;
  stumble?: Stumble;
  /** Leaves the opponent lying stunned on the ground for this long. */
  floorStunMs?: number;
  /** Moves a blocking opponent back just as far. */
  pushesGuard?: boolean;
  /** Share of the damage that gets through a held block, when it isn't the usual one. */
  guardDamage?: number;
  /** Which part of an auto combo this is. Left out for ordinary strikes. */
  combo?: 'hit' | 'finisher';
}

export interface HurtBox {
  x: number;
  y: number;
  width: number;
  height: number;
}
