import {
  BAR_SLOTS,
  FIGHTS_PER_LEVEL,
  fightPlan,
  FIRST_STEP_AT,
  LEVELS,
  lockedMoves,
  MAX_POWER,
  POINTS,
  powersToStats,
  SKILL_SLOT_POWER,
  SKILL_SLOTS_PER_POINT_SLOT,
  SKILL_SLOTS,
  styleCareer,
  WINS_TO_PASS,
  type FightPlan,
} from '../data/career';
import { emptyStats } from '../data/gameDesign';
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
 * What the player does next. 'between' is the choice of training or the next fight. 'pick_level'
 * comes once every level has been beaten.
 */
export type CareerStep = 'pick_level' | 'pick_style' | 'fight' | 'training' | 'between';
const STEPS: readonly CareerStep[] = ['pick_level', 'pick_style', 'fight', 'training', 'between'];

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
  /** Slots of the skill bar. Two cost as much as one of power. */
  skill: number;
}

/** What spending led to. */
export interface Gains {
  moves: readonly LearnableMove[];
  /** Powers that reached a step that can be felt: a plus, or the one on the way to it. */
  steps: readonly { stat: SkillStat; isPlus: boolean }[];
}

export interface LevelResult {
  level: number;
  wins: number;
  hasPassed: boolean;
  /** This was the last level, beaten for the first time. */
  isGameBeaten: boolean;
}

export interface OpponentBuild {
  style: FightingStyle;
  stats: SkillStats;
  learned: number;
  isTrained: boolean;
  locked: ReadonlySet<MoveLock>;
}

interface SavedCareer {
  level: number;
  fight: number;
  wins: number;
  attempt: number;
  failures: number;
  step: CareerStep;
  style: FightingStyle;
  isBeaten: boolean;
  points: number;
  powers: SkillStats;
  /** Slots filled in each level's power bars, and the most fights won there. */
  levels: { filled: SkillStats; best: number }[];
  styles: Partial<Record<FightingStyle, StyleProgress>>;
}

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
 * The player's way through the levels: fights, training, points, power and the moves they know.
 * It only keeps count. The scenes run the fights and the pages ask the questions.
 */
export class Career {
  public level = 1;
  /** The fight coming up or going on, from 1. */
  public fight = 1;
  /** Fights won so far in this level. */
  public wins = 0;
  public step: CareerStep = 'fight';
  /** The style for this level. */
  public style: FightingStyle = 'street';
  public isBeaten = false;
  /** Points not spent yet. */
  public points = 0;
  /** Slots filled over the whole game. */
  public powers = emptyStats();

  private readonly pointsPerSlot: number;
  /** Times a level has been started, so that a repeat brings other opponents. */
  private attempt = 0;
  /** Times in a row this level has been failed. */
  private failures = 0;
  private levels = Array.from({ length: LEVELS }, () => ({ filled: emptyStats(), best: 0 }));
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
    const saved = value as Partial<Record<keyof SavedCareer, unknown>>;
    career.level = readCount(saved.level, LEVELS, 1);
    career.fight = readCount(saved.fight, FIGHTS_PER_LEVEL, 1);
    career.wins = readCount(saved.wins, career.fight - 1);
    career.attempt = readCount(saved.attempt, Number.MAX_SAFE_INTEGER);
    career.failures = readCount(saved.failures, Number.MAX_SAFE_INTEGER);
    career.isBeaten = saved.isBeaten === true;
    career.points = readCount(saved.points, Number.MAX_SAFE_INTEGER);
    career.powers = readPowers(saved.powers, MAX_POWER);
    const levels = Array.isArray(saved.levels) ? (saved.levels as unknown[]) : [];
    career.levels = career.levels.map((_, i) => {
      const level = (levels[i] ?? {}) as { filled?: unknown; best?: unknown };
      return { filled: readPowers(level.filled, BAR_SLOTS), best: readCount(level.best, FIGHTS_PER_LEVEL) };
    });
    const styles = (saved.styles ?? {}) as Partial<Record<FightingStyle, Partial<StyleProgress> | null>>;
    for (const [id, progress] of career.styles) {
      progress.isKnown ||= styles[id]?.isKnown === true;
      progress.slots = readCount(styles[id]?.slots, styleCareer(id).moves.length * SKILL_SLOTS);
      progress.isTrained = styles[id]?.isTrained === true;
    }
    const style = readStyle(saved.style);
    career.style = career.level > 1 && career.progressIn(style).isKnown ? style : 'street';
    const step = STEPS.find((id) => id === saved.step) ?? 'fight';
    career.step = step === 'pick_level' && !career.isBeaten ? 'fight' : step;
    return career;
  }

  public toJSON(): SavedCareer {
    const { level, fight, wins, attempt, failures, step, style, isBeaten, points, powers, levels } = this;
    return {
      level, fight, wins, attempt, failures, step, style, isBeaten, points, powers, levels,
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

  /** Skill slots filled since the last move learned. */
  public get skillFilled(): number {
    return this.progressIn(this.style).slots % SKILL_SLOTS;
  }

  /** Skill slots left before this style has nothing more to teach. */
  public get skillLeft(): number {
    return styleCareer(this.style).moves.length * SKILL_SLOTS - this.progressIn(this.style).slots;
  }

  // --- Points ---

  /** What a round's clean moves are worth. Each different move counts once. */
  public score(moves: ReadonlySet<AttackKind | GrappleMove>, isTraining: boolean): number {
    const learned = this.learnedIn(this.style);
    const newest: readonly string[] = styleCareer(this.style).moves.slice(Math.max(0, learned - POINTS.newMoves), learned);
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

  /** Slots filled in this level's bar. */
  public filledIn(stat: SkillStat): number {
    return this.levels[this.level - 1].filled[stat];
  }

  /** Slots that can still go into a power on this level. */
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
      this.levels[this.level - 1].filled[stat] += slots;
      if (Math.floor(after / BAR_SLOTS) > Math.floor(before / BAR_SLOTS)) {
        steps.push({ stat, isPlus: true });
      } else if (before % BAR_SLOTS < FIRST_STEP_AT && after % BAR_SLOTS >= FIRST_STEP_AT) {
        steps.push({ stat, isPlus: false });
      }
    }
    const learned = this.learnedIn(this.style);
    const wanted = Math.min(skill, this.skillLeft);
    const bought = take(Math.ceil(wanted / SKILL_SLOTS_PER_POINT_SLOT), Infinity) * SKILL_SLOTS_PER_POINT_SLOT;
    this.editProgress(this.style).slots += Math.min(wanted, bought);
    return { steps, moves: styleCareer(this.style).moves.slice(learned, this.learnedIn(this.style)) };
  }

  public get stats(): SkillStats {
    return powersToStats(this.powers);
  }

  // --- Levels, fights and training ---

  public bestIn(level: number): number {
    return this.levels[level - 1].best;
  }

  /** True until the player starts their very first fight. */
  public get isNew(): boolean {
    return this.attempt === 0;
  }

  public get plan(): FightPlan {
    return fightPlan(this.level, this.fight, this.style, this.failures);
  }

  /** Starts a level, or starts it again. Level 1 is always Street Fighting. */
  public startLevel(level: number): void {
    this.level = level;
    this.fight = 1;
    this.wins = 0;
    this.attempt += 1;
    if (level === 1) {
      this.pickStyle('street');
    } else {
      this.step = 'pick_style';
    }
  }

  /** Settles the style for the whole level. One the player doesn't know yet starts with its basics. */
  public pickStyle(style: FightingStyle): void {
    this.style = style;
    this.editProgress(style).isKnown = true;
    this.step = 'fight';
  }

  /** Counts a finished fight and returns how the level went, if that was its last. */
  public finishFight(hasWon: boolean): LevelResult | null {
    this.wins += hasWon ? 1 : 0;
    if (this.fight < FIGHTS_PER_LEVEL) {
      this.fight += 1;
      this.step = 'between';
      return null;
    }
    const { level, wins } = this;
    const hasPassed = wins >= WINS_TO_PASS;
    const isGameBeaten = hasPassed && level === LEVELS && !this.isBeaten;
    const record = this.levels[level - 1];
    record.best = Math.max(record.best, wins);
    this.failures = hasPassed ? 0 : this.failures + 1;
    this.isBeaten ||= isGameBeaten;
    if (this.isBeaten) {
      this.fight = 1;
      this.wins = 0;
      this.step = 'pick_level';
    } else {
      this.startLevel(hasPassed ? level + 1 : level);
    }
    return { level, wins, hasPassed, isGameBeaten };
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
    const share = this.learnedIn(ownStyle) / styleCareer(ownStyle).moves.length + plan.learnedOffset;
    const learned = Math.round(Math.min(1, Math.max(0, share)) * styleCareer(style).moves.length);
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
    if (this.level === 1) {
      return 'street';
    }
    const start = this.level * 5 + this.attempt * 3;
    return STYLE_IDS[(start + this.fight * 5 + index * 2) % STYLE_IDS.length];
  }
}
