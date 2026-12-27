import { emptyStats, MAX_STAT } from '../data/gameDesign';
import type { SkillStat, SkillStats } from '../types';
import { element, make } from './dom';
import { skillMeter, SKILLS } from './skillMeter';

export interface SkillPointsPrompt {
  points: number;
  currentStats: SkillStats;
  /** Called with what the player bought, which is nothing if they skipped. */
  onDone: (added: SkillStats) => void;
}

/** The page between rounds where points are spent on Skills. */
export class SkillPointsPage {
  private readonly modal = element('skill-points-modal');
  private readonly pointsLeft = element('skill-points-left');
  private readonly rows = element('skill-points-rows');
  private readonly saveButton = element<HTMLButtonElement>('btn-skills-save');
  private readonly listeners = new AbortController();
  private prompt: SkillPointsPrompt | null = null;
  private added = emptyStats();

  public constructor() {
    const { signal } = this.listeners;
    this.modal.hidden = true;
    this.saveButton.addEventListener('click', () => this.finish(this.added), { signal });
    element('btn-skills-skip').addEventListener('click', () => this.finish(emptyStats()), { signal });
  }

  public get isOpen(): boolean {
    return this.prompt !== null;
  }

  public open(prompt: SkillPointsPrompt): void {
    this.prompt = prompt;
    this.added = emptyStats();
    this.render(prompt);
    this.modal.hidden = false;
  }

  public destroy(): void {
    this.listeners.abort();
  }

  private finish(added: SkillStats): void {
    const { prompt } = this;
    this.prompt = null;
    this.modal.hidden = true;
    prompt?.onDone(added);
  }

  private render(prompt: SkillPointsPrompt): void {
    const spent = Object.values(this.added).reduce((sum, count) => sum + count, 0);
    const left = prompt.points - spent;
    this.pointsLeft.textContent = String(left);
    this.saveButton.disabled = spent === 0;

    const stepButton = (id: SkillStat, label: string, step: 1 | -1, isDisabled: boolean): HTMLElement => {
      const button = make('button', 'sketch-btn skill-step', step > 0 ? '+' : '−') as HTMLButtonElement;
      button.type = 'button';
      button.disabled = isDisabled;
      button.setAttribute('aria-label', `${step > 0 ? 'Add to' : 'Take from'} ${label}`);
      button.addEventListener('click', () => {
        this.added[id] += step;
        this.render(prompt);
      });
      return button;
    };
    this.rows.replaceChildren(
      ...SKILLS.map(({ id, label, effect }) => {
        const value = prompt.currentStats[id];
        const added = this.added[id];
        return make('div', 'skill-row', [
          stepButton(id, label, -1, added === 0),
          make('div', 'skill-row__middle', [
            make('div', 'skill-row__title', [
              make('strong', 'skill-row__name', label),
              make('span', 'skill-row__effect', effect),
            ]),
            skillMeter(value, added),
          ]),
          stepButton(id, label, 1, left === 0 || value + added >= MAX_STAT),
        ]);
      }),
    );
  }
}
