import {
  BAR_SLOTS,
  FIGHTS_PER_ZONE,
  fightPlan,
  FIRST_STEP_AT,
  lockedMoves,
  MAX_POWER,
  POINTS,
  powersToStats,
  REPLAYS_PAY_IN_FULL,
  SETS_PER_STYLE,
  SKILL_SLOT_POWER,
  SKILL_SLOTS,
  styleCareer,
  WINS_TO_PASS,
  type FightPlan,
} from '../data/career';
import { emptyStats } from '../data/gameDesign';
import { ZONES, type ZoneId } from '../data/places';
import { readStyle, STYLE_IDS } from '../data/styles';
import type {
  AttackKind,
  FightingStyle,
  GrappleMove,
  LearnableMove,
  MoveLock,
  SkillStat,
  SkillStats,
} from '../types';

/**
 * What the player does next. 'between' is the choice of training or the next fight. 'pick_zone'
 * comes first, and again after each zone that is cleared.
 */
export type CareerStep = 'pick_zone' | 'pick_style' | 'fight' | 'training' | 'between';
const STEPS: readonly CareerStep[] = ['pick_zone', 'pick_style', 'fight', 'training', 'between'];

export const POWERS: readonly SkillStat[] = ['speed', 'strength', 'endurance', 'intuition'];

export interface StyleProgress {
  isKnown: boolean;
  /** Skill slots filled over the whole game. */
  slots: number;
  /** Has been to the style's training, which opens its combination kicks. */
  isTrained: boolean;
}

/** What one round's points were spent on. */
export interface Spending {
  powers: SkillStats;
  skill: number;
}

/** What spending led to. */
export interface Gains {
  moves: readonly LearnableMove[];
  /** Powers that reached a step that can be felt: a plus, or the one on the way to it. */
  steps: readonly { stat: SkillStat; isPlus: boolean }[];
}

export interface ZoneResult {
  zone: ZoneId;
  wins: number;
  hasPassed: boolean;
  /** Every zone has now been cleared for the first time, which opens the free modes. */
  opensModes: boolean;
}

interface ZoneProgress {
  /** Slots filled in the power bars this time around. */
  filled: SkillStats;
  /** The most fights won in one go. */
  best: number;
  /** Times it has been cleared. */
  clears: number;
}

export interface OpponentBuild {
  style: FightingStyle;
  stats: SkillStats;
  learned: number;
  isTrained: boolean;
  locked: ReadonlySet<MoveLock>;
}

interface SavedCareer {
  zone: ZoneId;
  fight: number;
  wins: number;
  attempt: number;
  failures: number;
  step: CareerStep;
  style: FightingStyle;
  areModesOpen: boolean;
  points: number;
  powers: SkillStats;
  zones: Record<ZoneId, ZoneProgress>;
  styles: Partial<Record<FightingStyle, StyleProgress>>;
}

/** The parts of a save from when there were ten levels in a fixed order. */
interface LevelSave {
  level: number;
  isBeaten: boolean;
  levels: { filled: SkillStats; best: number }[];
}
/** The zones that were levels 1, 2 and 3. */
const ZONES_OF_LEVELS: readonly ZoneId[] = ['schoolyard', 'streets', 'underground'];

function readCount(value: unknown, max: number, min = 0): number {
  return typeof value === 'number' && Number.isFinite(value)
    ? Math.min(max, Math.max(min, Math.floor(value)))
    : min;
}

function readPowers(value: unknown, max: number): SkillStats {
  const saved = (value ?? {}) as Partial<SkillStats>;
  const powers = emptyStats();
  for (const stat of POWERS) {
    powers[stat] = readCount(saved[stat], max);
  }
  return powers;
}

const total = (powers: SkillStats): number => POWERS.reduce((sum, stat) => sum + powers[stat], 0);

/**
 * The player's way through the zones: fights, training, points, power and the moves they know.
 * It only keeps count. The scenes run the fights and the pages ask the questions.
 */
export class Career {
  public zone: ZoneId = ZONES[0].id;
  /** The fight coming up or going on, from 1. */
  public fight = 1;
  /** Fights won so far in this zone. */
  public wins = 0;
  public step: CareerStep = 'pick_zone';
  /** The style for this zone. */
  public style: FightingStyle = 'street';
  /** Stays true once it is, even when more zones are added. */
  public areModesOpen = false;
  /** Points not spent yet. */
  public points = 0;
  /** Slots filled over the whole game. */
  public powers = emptyStats();

  private readonly pointsPerSlot: number;
  /** Times a zone has been started, so that a repeat brings other opponents. */
  private attempt = 0;
  /** Times in a row this zone has been failed. */
  private failures = 0;
  private readonly zones = new Map<ZoneId, ZoneProgress>(
    ZONES.map(({ id }) => [id, { filled: emptyStats(), best: 0, clears: 0 }]),
  );
  private styles = new Map<FightingStyle, StyleProgress>(
    STYLE_IDS.map((id) => [id, { isKnown: id === 'street', slots: 0, isTrained: false }]),
  );

  public constructor(pointsPerSlot: number = POINTS.perSlot) {
    this.pointsPerSlot = pointsPerSlot;
  }

  /** Reads a saved career. Anything missing or invalid starts from nothing. */
  public static read(value: unknown, pointsPerSlot?: number): Career {
    const career = new Career(pointsPerSlot);
    if (typeof value !== 'object' || value === null) {
      return career;
    }
    const saved = ('levels' in value ? fromLevels(value) : value) as Partial<Record<keyof SavedCareer, unknown>>;
    career.zone = ZONES.find(({ id }) => id === saved.zone)?.id ?? career.zone;
    career.fight = readCount(saved.fight, FIGHTS_PER_ZONE, 1);
    career.wins = readCount(saved.wins, career.fight - 1);
    career.attempt = readCount(saved.attempt, Number.MAX_SAFE_INTEGER);
    career.failures = readCount(saved.failures, Number.MAX_SAFE_INTEGER);
    career.points = readCount(saved.points, Number.MAX_SAFE_INTEGER);
    career.powers = readPowers(saved.powers, MAX_POWER);
    const zones = (saved.zones ?? {}) as Partial<Record<ZoneId, Partial<ZoneProgress> | null>>;
    for (const [id, progress] of career.zones) {
      progress.filled = readPowers(zones[id]?.filled, BAR_SLOTS);
      progress.best = readCount(zones[id]?.best, FIGHTS_PER_ZONE);
      progress.clears = readCount(zones[id]?.clears, Number.MAX_SAFE_INTEGER);
    }
    career.areModesOpen = saved.areModesOpen === true || career.hasClearedAll;
    const styles = (saved.styles ?? {}) as Partial<Record<FightingStyle, Partial<StyleProgress> | null>>;
    for (const [id, progress] of career.styles) {
      progress.isKnown ||= styles[id]?.isKnown === true;
      progress.slots = readCount(styles[id]?.slots, SETS_PER_STYLE * SKILL_SLOTS);
      progress.isTrained = styles[id]?.isTrained === true;
    }
    const style = readStyle(saved.style);
    career.style = !career.isFirstZone && career.progressIn(style).isKnown ? style : 'street';
    career.step = career.isNew ? 'pick_zone' : (STEPS.find((id) => id === saved.step) ?? 'pick_zone');
    return career;
  }

  public toJSON(): SavedCareer {
    const { zone, fight, wins, attempt, failures, step, style, areModesOpen, points, powers } = this;
    return {
      zone, fight, wins, attempt, failures, step, style, areModesOpen, points, powers,
      zones: Object.fromEntries(this.zones) as Record<ZoneId, ZoneProgress>,
      styles: Object.fromEntries(this.styles),
    };
  }

  // --- Styles and moves ---

  /** Boxing is Street Fighting's training, so it shares its progress. */
  public progressIn(style: FightingStyle): Readonly<StyleProgress> {
    return this.editProgress(style);
  }

  private editProgress(style: FightingStyle): StyleProgress {
    return this.styles.get(style === 'boxing' ? 'street' : style)!;
  }

  public learnedIn(style: FightingStyle): number {
    return Math.floor(this.progressIn(style).slots / SKILL_SLOTS);
  }

  public lockedIn(style: FightingStyle): ReadonlySet<MoveLock> {
    return lockedMoves(style, this.learnedIn(style), this.progressIn(style).isTrained);
  }

  /** Skill slots filled since the last set of moves. */
  public get skillFilled(): number {
    return this.progressIn(this.style).slots % SKILL_SLOTS;
  }

  /** Skill slots left before this style has nothing more to teach. */
  public get skillLeft(): number {
    return SETS_PER_STYLE * SKILL_SLOTS - this.progressIn(this.style).slots;
  }

  // --- Points ---

  /** What a round's clean moves are worth. Each different move counts once. */
  public score(moves: ReadonlySet<AttackKind | GrappleMove>, isTraining: boolean): number {
    const newest: readonly string[] = styleCareer(this.style).sets[this.learnedIn(this.style) - 1] ?? [];
    let points = 0;
    for (const move of moves) {
      points += newest.includes(move) ? POINTS.perNewMove : POINTS.perMove;
    }
    return isTraining ? Math.ceil(points * POINTS.trainingShare) : points;
  }

  public get slotsToSpend(): number {
    return Math.floor(this.points / this.pointsPerSlot);
  }

  /** Points still missing for the next slot. */
  public get pointsToNextSlot(): number {
    return this.pointsPerSlot - (this.points % this.pointsPerSlot);
  }

  /** Slots filled in this zone's bar. */
  public filledIn(stat: SkillStat): number {
    return this.zones.get(this.zone)!.filled[stat];
  }

  /** Slots that can still go into a power in this zone. */
  public roomIn(stat: SkillStat): number {
    return Math.min(BAR_SLOTS - this.filledIn(stat), MAX_POWER - this.powers[stat]);
  }

  public get hasRoom(): boolean {
    return this.skillLeft > 0 || POWERS.some((stat) => this.roomIn(stat) > 0);
  }

  /** Spends points on what was asked for, as far as there are points and room for it. */
  public spend({ powers, skill }: Spending): Gains {
    const steps: { stat: SkillStat; isPlus: boolean }[] = [];
    const take = (wanted: number, room: number): number => {
      const slots = Math.max(0, Math.min(wanted, room, this.slotsToSpend));
      this.points -= slots * this.pointsPerSlot;
      return slots;
    };
    for (const stat of POWERS) {
      const before = this.powers[stat];
      const slots = take(powers[stat], this.roomIn(stat));
      const after = before + slots;
      this.powers[stat] = after;
      this.zones.get(this.zone)!.filled[stat] += slots;
      if (Math.floor(after / BAR_SLOTS) > Math.floor(before / BAR_SLOTS)) {
        steps.push({ stat, isPlus: true });
      } else if (before % BAR_SLOTS < FIRST_STEP_AT && after % BAR_SLOTS >= FIRST_STEP_AT) {
        steps.push({ stat, isPlus: false });
      }
    }
    const learned = this.learnedIn(this.style);
    this.editProgress(this.style).slots += take(skill, this.skillLeft);
    return { steps, moves: styleCareer(this.style).sets.slice(learned, this.learnedIn(this.style)).flat() };
  }

  public get stats(): SkillStats {
    return powersToStats(this.powers);
  }

  // --- Zones, fights and training ---

  public bestIn(zone: ZoneId): number {
    return this.zones.get(zone)!.best;
  }

  public hasCleared(zone: ZoneId): boolean {
    return this.zones.get(zone)!.clears > 0;
  }

  /** Times any zone has been cleared, counting replays. */
  private get clears(): number {
    return [...this.zones.values()].reduce((sum, { clears }) => sum + clears, 0);
  }

  private get hasClearedAll(): boolean {
    return ZONES.every(({ id }) => this.hasCleared(id));
  }

  /** Until a zone has been cleared, wherever that is, everyone fights in Street Fighting. */
  private get isFirstZone(): boolean {
    return this.clears === 0;
  }

  /** True until the player starts their very first fight. */
  public get isNew(): boolean {
    return this.attempt === 0;
  }

  public get plan(): FightPlan {
    return fightPlan(this.clears, this.fight, this.style, this.failures);
  }

  /** Starts any zone, for the first time or again. */
  public startZone(zone: ZoneId): void {
    if (zone !== this.zone) {
      this.failures = 0;
    }
    this.zone = zone;
    this.fight = 1;
    this.wins = 0;
    this.attempt += 1;
    if (REPLAYS_PAY_IN_FULL) {
      this.zones.get(zone)!.filled = emptyStats();
    }
    if (this.isFirstZone) {
      this.pickStyle('street');
    } else {
      this.step = 'pick_style';
    }
  }

  /** Settles the style for the whole zone. One the player doesn't know yet starts with its basics. */
  public pickStyle(style: FightingStyle): void {
    this.style = style;
    this.editProgress(style).isKnown = true;
    this.step = 'fight';
  }

  /** Counts a finished fight and returns how the zone went, if that was its last. */
  public finishFight(hasWon: boolean): ZoneResult | null {
    this.wins += hasWon ? 1 : 0;
    if (this.fight < FIGHTS_PER_ZONE) {
      this.fight += 1;
      this.step = 'between';
      return null;
    }
    const { zone, wins } = this;
    const hasPassed = wins >= WINS_TO_PASS;
    const progress = this.zones.get(zone)!;
    progress.best = Math.max(progress.best, wins);
    if (!hasPassed) {
      this.failures += 1;
      this.startZone(zone);
      return { zone, wins, hasPassed, opensModes: false };
    }
    progress.clears += 1;
    this.failures = 0;
    this.fight = 1;
    this.wins = 0;
    this.step = 'pick_zone';
    const opensModes = !this.areModesOpen && this.hasClearedAll;
    this.areModesOpen ||= opensModes;
    return { zone, wins, hasPassed, opensModes };
  }

  /** Training opens the style's combination kicks right away, so they can be tried there. */
  public startTraining(): void {
    this.step = 'training';
    this.train(this.style);
  }

  public train(style: FightingStyle): void {
    this.editProgress(style).isTrained = true;
  }

  public goToFight(): void {
    this.step = 'fight';
  }

  // --- Opponents ---

  /**
   * An opponent for the player as they are now. Its power is spread evenly over the four, so putting
   * their own where it suits them still gets the player ahead.
   */
  public buildOpponent(plan: FightPlan, style: FightingStyle, ownStyle: FightingStyle = this.style): OpponentBuild {
    const skillSlots = [...this.styles.values()].reduce((sum, { slots }) => sum + slots, 0);
    const earned = total(this.powers) + skillSlots * SKILL_SLOT_POWER;
    const each = Math.min(MAX_POWER, Math.round((earned / POWERS.length) * plan.power));
    const learned = Math.min(SETS_PER_STYLE, Math.max(0, this.learnedIn(ownStyle) + plan.learnedOffset));
    const { isTrained } = this.progressIn(ownStyle);
    return {
      style,
      learned,
      isTrained,
      stats: powersToStats({ speed: each, strength: each, endurance: each, intuition: each }),
      locked: lockedMoves(style, learned, isTrained),
    };
  }

  /** The style of an opponent in the coming fight. The same one comes back after a reload. */
  public opponentStyle(index: number): FightingStyle {
    if (this.isFirstZone) {
      return 'street';
    }
    const start = (ZONES.findIndex(({ id }) => id === this.zone) + 1) * 5 + this.attempt * 3;
    return STYLE_IDS[(start + this.fight * 5 + index * 2) % STYLE_IDS.length];
  }
}

/**
 * Turns a save with levels into one with zones. Power, moves and points stay. Someone in one of the
 * levels that are zones now carries on there, and anyone else picks a zone.
 */
function fromLevels(save: object): object {
  const old = save as Partial<Record<keyof LevelSave | keyof SavedCareer, unknown>>;
  const levels = (Array.isArray(old.levels) ? old.levels : []) as (Partial<LevelSave['levels'][number]> | null)[];
  const isCleared = (level: (typeof levels)[number]): boolean => readCount(level?.best, FIGHTS_PER_ZONE) >= WINS_TO_PASS;
  const zones = Object.fromEntries(
    ZONES_OF_LEVELS.map((id, i) => [
      id,
      { filled: levels[i]?.filled, best: levels[i]?.best, clears: isCleared(levels[i] ?? null) ? 1 : 0 },
    ]),
  );
  const zone = ZONES_OF_LEVELS[readCount(old.level, Number.MAX_SAFE_INTEGER, 1) - 1];
  // Winning a level led straight to the next one's style. Now it leads to a choice of zone.
  const hasJustWon = old.step === 'pick_style' && readCount(old.failures, Number.MAX_SAFE_INTEGER) === 0;
  const carriesOn = zone !== undefined && old.step !== 'pick_level' && !hasJustWon;
  return {
    ...old,
    zones,
    areModesOpen: old.isBeaten,
    zone,
    ...(carriesOn ? {} : { step: 'pick_zone', fight: 1, wins: 0, failures: 0 }),
  };
}
