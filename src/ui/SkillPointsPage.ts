import { BAR_SLOTS, MAX_POWER, SKILL_SLOTS, SKILL_SLOTS_PER_POINT_SLOT } from '../data/career';
import { emptyStats } from '../data/gameDesign';
import { POWERS, type Career, type Spending } from '../progression/Career';
import { element, make } from './dom';
import { plusMarks, SKILLS, slotMeter } from './skillMeter';
import { levelText } from './CareerPages';

export interface SkillPointsPrompt {
  career: Career;
  /** Points from the round that just ended, and the different moves that earned them. */
  earned: number;
  moves: number;
  onDone: (spending: Spending) => void;
}

interface Row {
  label: string;
  note: string;
  /** Slots filled before this round, and the ones about to be. */
  filled: number;
  added: number;
  /** Boxes to mark as added, when that isn't all of them. */
  shown?: number;
  size: number;
  isFull: boolean;
  className?: string;
  change: (step: 1 | -1) => void;
}

/** The page after a round, where points go into power or into learning moves. */
export class SkillPointsPage {
  private readonly modal = element('skill-points-modal');
  private readonly earned = element('skill-points-earned');
  private readonly pointsLeft = element('skill-points-left');
  private readonly rows = element('skill-points-rows');
  private readonly saveButton = element<HTMLButtonElement>('btn-skills-save');
  private readonly listeners = new AbortController();
  private prompt: SkillPointsPrompt | null = null;
  private spending: Spending = { powers: emptyStats(), skill: 0 };

  public constructor() {
    const { signal } = this.listeners;
    this.modal.hidden = true;
    this.saveButton.addEventListener('click', () => this.finish(), { signal });
  }

  public get isOpen(): boolean {
    return this.prompt !== null;
  }

  public open(prompt: SkillPointsPrompt): void {
    this.prompt = prompt;
    this.spending = { powers: emptyStats(), skill: 0 };
    const { earned, moves } = prompt;
    this.earned.textContent = `+${earned} ${earned === 1 ? 'point' : 'points'} for ${moves} different ${moves === 1 ? 'move' : 'moves'}`;
    this.render(prompt);
    this.modal.hidden = false;
  }

  public destroy(): void {
    this.listeners.abort();
  }

  private finish(): void {
    const { prompt } = this;
    this.prompt = null;
    this.modal.hidden = true;
    prompt?.onDone(this.spending);
  }

  private render(prompt: SkillPointsPrompt): void {
    const { career } = prompt;
    const { powers, skill } = this.spending;
    const spent = skill / SKILL_SLOTS_PER_POINT_SLOT + POWERS.reduce((sum, stat) => sum + powers[stat], 0);
    const left = career.slotsToSpend - spent;
    this.pointsLeft.textContent = String(left);
    this.saveButton.textContent = left > 0 ? 'Keep the rest' : 'Done';

    const rows: Row[] = SKILLS.map(({ id, label, effect }) => {
      const total = career.powers[id] + powers[id];
      const toPlus = BAR_SLOTS - (total % BAR_SLOTS);
      return {
        label: `${label}${plusMarks(total)}`,
        note:
          total >= MAX_POWER
            ? 'Full'
            : career.roomIn(id) === 0
              ? 'Full for this level'
              : total > 0
                ? `${toPlus} to next +`
                : effect,
        filled: career.filledIn(id),
        added: powers[id],
        size: BAR_SLOTS,
        isFull: powers[id] >= career.roomIn(id),
        change: (step) => {
          powers[id] += step;
        },
      };
    });
    const { skillFilled, skillLeft, style } = career;
    const skillNow = skillFilled + skill;
    // Past a full bar, the next one starts
    const isPastFull = skillNow > SKILL_SLOTS;
    const toUnlock = (isPastFull ? 2 : 1) * SKILL_SLOTS - skillNow;
    rows.push({
      label: 'Skill',
      note: skillLeft === 0 ? `${levelText(career, style)}: all learned` : toUnlock === 0 ? 'New move!' : `${levelText(career, style)}. ${toUnlock} to a new move`,
      filled: skillLeft === 0 ? SKILL_SLOTS : isPastFull ? 0 : skillFilled,
      added: skill,
      shown: isPastFull ? skillNow - SKILL_SLOTS : skill,
      size: SKILL_SLOTS,
      isFull: skill >= skillLeft,
      className: 'skill-row--skill',
      change: (step) => {
        this.spending.skill += step * SKILL_SLOTS_PER_POINT_SLOT;
      },
    });
    this.rows.replaceChildren(...rows.map((row) => this.renderRow(prompt, row, left)));
  }

  private renderRow(prompt: SkillPointsPrompt, row: Row, left: number): HTMLElement {
    const stepButton = (step: 1 | -1, isDisabled: boolean): HTMLElement => {
      const button = make('button', 'sketch-btn skill-step', step > 0 ? '+' : '−') as HTMLButtonElement;
      button.type = 'button';
      button.disabled = isDisabled;
      button.setAttribute('aria-label', `${step > 0 ? 'Add to' : 'Take from'} ${row.label}`);
      button.addEventListener('click', () => {
        row.change(step);
        this.render(prompt);
      });
      return button;
    };
    return make('div', `skill-row ${row.className ?? ''}`, [
      stepButton(-1, row.added === 0),
      make('div', 'skill-row__middle', [
        make('div', 'skill-row__title', [
          make('strong', 'skill-row__name', row.label),
          make('span', 'skill-row__effect', row.note),
        ]),
        slotMeter(row.filled, row.shown ?? row.added, row.size),
      ]),
      stepButton(1, left === 0 || row.isFull),
    ]);
  }
}
