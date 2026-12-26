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
  | 'shin_low';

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
 * Close-range moves. Holding grapple and rolling starts a roll throw or a ground and pound, a block
 * sometimes turns into a catch throw, and taps choose the rest, depending on the style.
 */
export type GrappleMove =
  | 'headbutt'
  | 'knee'
  | 'flip'
  | 'clinch_knee'
  | 'clinch_elbow'
  | 'clinch_dump'
  | 'shove'
  | 'roll_throw'
  | 'ground_pound'
  | 'catch_throw';

/** What a fighter can do next while holding someone in a clinch. */
export type ClinchPress = 'knee' | 'elbow' | 'dump';

/** A held grapple button, and whether the press came straight after a tap. */
export type GrappleHold = 'held' | 'after_tap';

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
  | 'stomp';

export type FightingStyle = 'street' | 'muay_thai' | 'taekwondo';
export type GameMode = 'arena' | 'horde' | 'online';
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
  /** Grapple taps since the last frame. */
  grappleTaps?: number;
  grappleHold?: GrappleHold | null;
  /** Side of the screen the grapple thumb just rolled to, level or downward, while holding. */
  grappleRoll?: -1 | 1 | null;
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
