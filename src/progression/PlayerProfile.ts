import type {
  AvatarAppearance,
  FightingStyle,
  GameMode,
  HeadAccessory,
} from '../types';
import { defaultAppearance } from '../data/gameDesign';
import { readPadLayout, type MappedButton, type PadAction, type PadLayout } from '../data/padButtons';
import { readStyle, RECORDED_STYLE_IDS } from '../data/styles';
import { Career } from './Career';
import { TEST_SETTINGS } from './testSettings';

/** The version with Journey mode saves under another name, so neither overwrites the other. */
const STORAGE_KEY = 'stickwarriors.fighting.v1';
/** A copy of the save from before there were levels, whose Skills don't fit the new rules. */
const OLD_SAVE_KEY = 'stickwarriors.fighting.before-levels';

const VALID_HEAD_ACCESSORIES: ReadonlyArray<HeadAccessory> = [
  'none',
  'headband',
  'cap',
  'helmet',
];

/** One-on-one fights in a style. A fight is a whole match, not a round. */
export interface StyleRecord {
  fought: number;
  won: number;
}

/** What the stats page counts. */
export interface FightRecord {
  styles: Record<FightingStyle, StyleRecord>;
  /** The highest Horde wave reached. */
  bestWave: number;
  /** Enemies knocked out in Horde. */
  knockouts: number;
}

interface StoredProfilePayload {
  career?: unknown;
  style?: unknown;
  appearance?: Partial<AvatarAppearance>;
  storedSpecials?: number;
  record?: unknown;
  showSticks?: boolean;
  padLayout?: unknown;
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

/** Returns a saved record, counting anything missing or invalid as zero. */
function readRecord(value: unknown): FightRecord {
  const saved = (value ?? {}) as { styles?: Record<string, Partial<StyleRecord> | null> } & Partial<
    Record<'bestWave' | 'knockouts', unknown>
  >;
  const styles = {} as Record<FightingStyle, StyleRecord>;
  for (const id of RECORDED_STYLE_IDS) {
    const style = saved.styles?.[id];
    const won = clampNonNegativeInt(style?.won);
    styles[id] = { won, fought: Math.max(won, clampNonNegativeInt(style?.fought)) };
  }
  return {
    styles,
    bestWave: clampNonNegativeInt(saved.bestWave),
    knockouts: clampNonNegativeInt(saved.knockouts),
  };
}

/**
 * Persistent player progression profile backed by localStorage (`stickwarriors.fighting.v1`).
 * The way through the levels, fighting style, looks, record and unused special items are all kept.
 */
export class PlayerProfile {
  /** Levels, power, points and the moves learned. */
  public career: Career;
  /** The style for the free modes. In the levels, the career decides. */
  public style: FightingStyle;
  public appearance: AvatarAppearance;
  public storedSpecials: number;
  public record: FightRecord;
  /** Whether the on-screen sticks are shown. */
  public showSticks: boolean;
  /** What each button of a plugged-in controller does. */
  public padLayout: PadLayout;

  public constructor() {
    this.career = new Career(TEST_SETTINGS.pointsPerSlot);
    this.style = readStyle(null);
    this.appearance = defaultAppearance();
    this.storedSpecials = 0;
    this.record = readRecord(null);
    this.showSticks = true;
    this.padLayout = readPadLayout(null);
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

      if (parsed.career === undefined && !window.localStorage.getItem(OLD_SAVE_KEY)) {
        window.localStorage.setItem(OLD_SAVE_KEY, raw);
      }
      profile.career = Career.read(parsed.career, TEST_SETTINGS.pointsPerSlot);

      profile.style = readStyle(parsed.style);
      profile.appearance = readAppearance(parsed.appearance);

      profile.storedSpecials = clampNonNegativeInt(parsed.storedSpecials, 0);
      profile.record = readRecord(parsed.record);
      profile.showSticks = parsed.showSticks !== false;
      profile.padLayout = readPadLayout(parsed.padLayout);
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
        career: this.career.toJSON(),
        style: this.style,
        appearance: { ...this.appearance },
        storedSpecials: this.storedSpecials,
        record: this.record,
        showSticks: this.showSticks,
        padLayout: this.padLayout,
      };
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Safely ignore quota or sandboxed storage errors.
    }
  }

  public get level(): number {
    return this.career.level;
  }

  /** One-on-one fights in all styles together. */
  public get totalFights(): StyleRecord {
    const styles = Object.values(this.record.styles);
    return {
      fought: styles.reduce((sum, { fought }) => sum + fought, 0),
      won: styles.reduce((sum, { won }) => sum + won, 0),
    };
  }

  public recordFight(style: FightingStyle, hasWon: boolean): void {
    const record = this.record.styles[style];
    record.fought += 1;
    record.won += hasWon ? 1 : 0;
    this.save();
  }

  public recordWave(wave: number): void {
    if (wave > this.record.bestWave) {
      this.record.bestWave = wave;
      this.save();
    }
  }

  public recordKnockout(): void {
    this.record.knockouts += 1;
    this.save();
  }

  public setShowSticks(isShown: boolean): void {
    this.showSticks = isShown;
    this.save();
  }

  public setPadButton(button: MappedButton, action: PadAction): void {
    this.padLayout = { ...this.padLayout, [button]: action };
    this.save();
  }

  public resetPadLayout(): void {
    this.padLayout = readPadLayout(null);
    this.save();
  }

  /** The free modes open once every level has been beaten. Online is always open. */
  public isModeOpen(mode: GameMode): boolean {
    return mode === 'career' || mode === 'online' || this.career.isBeaten || TEST_SETTINGS.isAllOpen;
  }

  /** Whether a style can be picked for the free modes. */
  public isStyleOpen(style: FightingStyle): boolean {
    return this.career.progressIn(style).isKnown || TEST_SETTINGS.isAllOpen;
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
    this.save();
  }
}
