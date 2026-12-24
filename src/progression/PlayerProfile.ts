import type {
  AvatarAppearance,
  CombatPath,
  HeadAccessory,
  SkillStat,
  SkillStats,
} from '../types';
import {
  COMBAT_PATHS,
  MAX_SPECIAL_SLOTS,
  MAX_STAT,
  defaultAppearance,
  emptyStats,
} from '../data/gameDesign';

const STORAGE_KEY = 'stickwarriors.profile.v2';

const BASE_UNLOCKED_MOVES: ReadonlyArray<string> = [
  'jab',
  'cross',
  'uppercut',
  'low_sweep',
  'front_kick',
  'high_kick',
  'air_kick',
  'special_rush',
];

const VALID_PATHS: ReadonlyArray<CombatPath> = [
  'unchosen',
  'fighter',
  'soldier',
  'cyber',
  'mystic',
];

const VALID_HEAD_ACCESSORIES: ReadonlyArray<HeadAccessory> = [
  'none',
  'headband',
  'cap',
  'helmet',
];

const SKILL_KEYS: ReadonlyArray<SkillStat> = [
  'speed',
  'strength',
  'endurance',
  'intuition',
];

interface StoredProfilePayload {
  stats?: Partial<SkillStats>;
  combatPath?: CombatPath;
  appearance?: Partial<AvatarAppearance>;
  unlockedMoves?: string[];
  specialSlots?: number;
  storedSpecials?: number;
  totalXp?: number;
}

function clampStat(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return 0;
  }
  return Math.min(MAX_STAT, Math.max(0, Math.round(value)));
}

function clampNonNegativeInt(value: unknown, fallback = 0): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return fallback;
  }
  return Math.max(0, Math.floor(value));
}

function isCombatPath(value: unknown): value is CombatPath {
  return typeof value === 'string' && (VALID_PATHS as ReadonlyArray<string>).includes(value);
}

function isHeadAccessory(value: unknown): value is HeadAccessory {
  return (
    typeof value === 'string' &&
    (VALID_HEAD_ACCESSORIES as ReadonlyArray<string>).includes(value)
  );
}

/** Returns a saved or received Combat Path, or the starting one if it isn't valid. */
export function readCombatPath(value: unknown): CombatPath {
  return isCombatPath(value) ? value : 'unchosen';
}

/** Returns a saved or received look, with defaults for any part that isn't valid. */
export function readAppearance(value: unknown): AvatarAppearance {
  const look = (typeof value === 'object' && value !== null ? value : {}) as Partial<
    Record<keyof AvatarAppearance, unknown>
  >;
  const defaults = defaultAppearance();
  const readColor = (color: unknown, fallback: number): number =>
    typeof color === 'number' && Number.isFinite(color) ? color : fallback;
  return {
    inkColor: readColor(look.inkColor, defaults.inkColor),
    accentColor: readColor(look.accentColor, defaults.accentColor),
    headSolid: typeof look.headSolid === 'boolean' ? look.headSolid : defaults.headSolid,
    headAccessory: isHeadAccessory(look.headAccessory)
      ? look.headAccessory
      : defaults.headAccessory,
    hasArmor: typeof look.hasArmor === 'boolean' ? look.hasArmor : defaults.hasArmor,
  };
}

/**
 * Persistent player progression profile backed by localStorage (`stickwarriors.profile.v2`).
 * Core stats, avatar customization, unlocked base moves, XP, and unused special items persist across rounds.
 */
export class PlayerProfile {
  public stats: SkillStats;
  public combatPath: CombatPath;
  public appearance: AvatarAppearance;
  public unlockedMoves: string[];
  public specialSlots: number;
  public storedSpecials: number;
  public totalXp: number;

  public constructor() {
    this.stats = emptyStats();
    this.combatPath = 'unchosen';
    this.appearance = defaultAppearance();
    this.unlockedMoves = [...BASE_UNLOCKED_MOVES];
    this.specialSlots = 1;
    this.storedSpecials = 0;
    this.totalXp = 0;
  }

  public static load(): PlayerProfile {
    const profile = new PlayerProfile();

    try {
      if (typeof window === 'undefined' || !window.localStorage) {
        return profile;
      }
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        return profile;
      }

      const parsed = JSON.parse(raw) as StoredProfilePayload | null;
      if (!parsed || typeof parsed !== 'object') {
        return profile;
      }

      if (parsed.stats && typeof parsed.stats === 'object') {
        for (const key of SKILL_KEYS) {
          profile.stats[key] = clampStat(parsed.stats[key]);
        }
      }

      profile.combatPath = readCombatPath(parsed.combatPath);
      profile.appearance = readAppearance(parsed.appearance);

      if (Array.isArray(parsed.unlockedMoves)) {
        const moves = parsed.unlockedMoves.filter(
          (item): item is string => typeof item === 'string' && item.length > 0,
        );
        if (moves.length > 0) {
          profile.unlockedMoves = Array.from(new Set([...BASE_UNLOCKED_MOVES, ...moves]));
        }
      }

      const pathMaxSpecials = COMBAT_PATHS[profile.combatPath].maxSpecials;
      const defaultSlots = Math.min(MAX_SPECIAL_SLOTS, Math.max(1, pathMaxSpecials));
      if (typeof parsed.specialSlots === 'number' && Number.isFinite(parsed.specialSlots)) {
        profile.specialSlots = Math.min(
          MAX_SPECIAL_SLOTS,
          Math.max(1, Math.floor(parsed.specialSlots)),
        );
      } else {
        profile.specialSlots = defaultSlots;
      }

      profile.storedSpecials = clampNonNegativeInt(parsed.storedSpecials, 0);
      profile.totalXp = clampNonNegativeInt(parsed.totalXp, 0);
    } catch {
      // Ignore storage access or JSON parsing errors and fall back to safe defaults.
    }

    return profile;
  }

  public save(): void {
    try {
      if (typeof window === 'undefined' || !window.localStorage) {
        return;
      }
      const payload: StoredProfilePayload = {
        stats: { ...this.stats },
        combatPath: this.combatPath,
        appearance: { ...this.appearance },
        unlockedMoves: [...this.unlockedMoves],
        specialSlots: this.specialSlots,
        storedSpecials: this.storedSpecials,
        totalXp: this.totalXp,
      };
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Safely ignore quota or sandboxed storage errors.
    }
  }

  public applyStatPoints(added: Partial<SkillStats>): void {
    for (const key of SKILL_KEYS) {
      const delta = added[key];
      if (typeof delta === 'number' && Number.isFinite(delta)) {
        this.stats[key] = clampStat(this.stats[key] + delta);
      }
    }
    this.save();
  }

  public setAppearance(patch: Partial<AvatarAppearance>): void {
    this.appearance = {
      ...this.appearance,
      ...patch,
    };
    this.save();
  }

  /**
   * Updates the active Combat Path.
   * When switching between two different chosen paths (matching the Boss Path-Switch rule),
   * preserves core fighting stats, appearance, unlocked base moves, and total XP,
   * while resetting path-specific stored gear.
   */
  public setCombatPath(nextPath: CombatPath): void {
    const prevPath = this.combatPath;
    const switchingChosenPaths =
      prevPath !== 'unchosen' && nextPath !== 'unchosen' && prevPath !== nextPath;

    this.combatPath = nextPath;
    this.specialSlots = Math.min(
      MAX_SPECIAL_SLOTS,
      Math.max(1, COMBAT_PATHS[nextPath].maxSpecials),
    );

    if (switchingChosenPaths || (prevPath !== 'unchosen' && nextPath === 'unchosen')) {
      this.storedSpecials = 0;
      this.unlockedMoves = this.unlockedMoves.filter((move) =>
        BASE_UNLOCKED_MOVES.includes(move),
      );
      if (this.unlockedMoves.length === 0) {
        this.unlockedMoves = [...BASE_UNLOCKED_MOVES];
      }
    }

    this.save();
  }

  public reset(): void {
    this.stats = emptyStats();
    this.combatPath = 'unchosen';
    this.appearance = defaultAppearance();
    this.unlockedMoves = [...BASE_UNLOCKED_MOVES];
    this.specialSlots = 1;
    this.storedSpecials = 0;
    this.totalXp = 0;
    this.save();
  }
}
