export type AimZone = 'high' | 'mid' | 'low';

export type AttackKind =
  | 'jab'
  | 'cross'
  | 'uppercut'
  | 'low_sweep'
  | 'front_kick'
  | 'high_kick'
  | 'air_kick'
  | 'special_rush'
  | 'cyber_shot';

export type FighterAction =
  | 'idle'
  | 'walk'
  | 'jump'
  | 'fall'
  | 'crouch'
  | 'attack'
  | 'special'
  | 'frustrated'
  | 'block'
  | 'dodge'
  | 'hitstun'
  | 'stunned'
  | 'knockdown'
  | 'ko'
  | 'victory';

export type CombatPath = 'unchosen' | 'fighter' | 'soldier' | 'cyber' | 'mystic';
export type GameMode = 'arena' | 'journey' | 'horde';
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
