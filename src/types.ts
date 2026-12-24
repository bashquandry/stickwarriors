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
  | 'special_rush'
  | 'cyber_shot';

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
  | 'frustrated'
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
 * Close-range moves. Taps choose the first three, holding grapple and rolling starts the next two,
 * and a block sometimes turns into a catch throw.
 */
export type GrappleMove =
  | 'headbutt'
  | 'knee'
  | 'flip'
  | 'roll_throw'
  | 'ground_pound'
  | 'catch_throw';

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

export type CombatPath = 'unchosen' | 'fighter' | 'soldier' | 'cyber' | 'mystic';
export type GameMode = 'arena' | 'journey' | 'horde' | 'online';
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

export type ItemKind = 'special_charge' | 'speed_boost' | 'cyber_gun';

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
  /** Shoots the gun in hand. */
  fireJustPressed?: boolean;
  /** Switches between a loaded gun and bare hands. */
  swapWeaponJustPressed?: boolean;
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
  stunDamage?: number;
}

export interface HurtBox {
  x: number;
  y: number;
  width: number;
  height: number;
}
