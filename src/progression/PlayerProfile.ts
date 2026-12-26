import type {
  AvatarAppearance,
  FightingStyle,
  HeadAccessory,
  SkillStat,
  SkillStats,
} from '../types';
import {
  MAX_STAT,
  defaultAppearance,
  emptyStats,
} from '../data/gameDesign';
import { readStyle } from '../data/styles';

/** The version with Journey mode saves under another name, so neither overwrites the other. */
const STORAGE_KEY = 'stickwarriors.fighting.v1';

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
  style?: FightingStyle | null;
  appearance?: Partial<AvatarAppearance>;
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

function isHeadAccessory(value: unknown): value is HeadAccessory {
  return (
    typeof value === 'string' &&
    (VALID_HEAD_ACCESSORIES as ReadonlyArray<string>).includes(value)
  );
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
 * Persistent player progression profile backed by localStorage (`stickwarriors.fighting.v1`).
 * Core stats, fighting style, avatar customization, XP, and unused special items persist across rounds.
 */
export class PlayerProfile {
  public stats: SkillStats;
  public style: FightingStyle;
  /** False until the player has picked a style themselves. */
  public hasChosenStyle: boolean;
  public appearance: AvatarAppearance;
  public storedSpecials: number;
  public totalXp: number;

  public constructor() {
    this.stats = emptyStats();
    this.style = readStyle(null);
    this.hasChosenStyle = false;
    this.appearance = defaultAppearance();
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

      profile.style = readStyle(parsed.style);
      profile.hasChosenStyle = parsed.style === profile.style;
      profile.appearance = readAppearance(parsed.appearance);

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
        style: this.hasChosenStyle ? this.style : null,
        appearance: { ...this.appearance },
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

  public setStyle(style: FightingStyle): void {
    this.style = style;
    this.hasChosenStyle = true;
    this.save();
  }

  public reset(): void {
    this.stats = emptyStats();
    this.style = readStyle(null);
    this.hasChosenStyle = false;
    this.appearance = defaultAppearance();
    this.storedSpecials = 0;
    this.totalXp = 0;
    this.save();
  }
}
