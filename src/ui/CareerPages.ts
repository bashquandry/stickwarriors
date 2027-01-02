import {
  FIGHTS_PER_ZONE,
  howTo,
  moveName,
  styleLevel,
  WINS_TO_PASS,
} from '../data/career';
import { ZONES, zoneOf, type ZoneId } from '../data/places';
import { emptyStats } from '../data/gameDesign';
import { STYLE_IDS, STYLES } from '../data/styles';
import type { Career, Gains, ZoneResult } from '../progression/Career';
import type { FightingStyle, LearnableMove, SkillStats } from '../types';
import { element, make } from './dom';
import { SKILLS } from './skillMeter';

/** What one fight or training brought, for the page after it. */
export interface FightTally {
  /** Null when the game was closed in between, so the details are gone. */
  kind: 'won' | 'lost' | 'training' | null;
  fight: number;
  points: number;
  powers: SkillStats;
  skill: number;
  moves: LearnableMove[];
}

export function emptyTally(): FightTally {
  return { kind: null, fight: 0, points: 0, powers: emptyStats(), skill: 0, moves: [] };
}

interface PageButton {
  label: string;
  isMain?: boolean;
  onPress: () => void;
}

/** "Level 2", how far the player is in a style. */
export function levelText(career: Career, style: FightingStyle): string {
  return `Level ${styleLevel(career.learnedIn(style))}`;
}

const list = (words: readonly string[]): string => words.join(', ');

/** The pages around the fights of a zone. Only one is open at a time, in one sheet. */
export class CareerPages {
  private readonly modal = element('career-modal');
  private readonly kicker = element('career-kicker');
  private readonly title = element('career-title');
  private readonly body = element('career-body');
  private readonly actions = element('career-actions');

  public constructor() {
    this.modal.hidden = true;
  }

  public get isOpen(): boolean {
    return !this.modal.hidden;
  }

  /** After a fight or training: what it brought, and what to do next. */
  public showBetween(
    career: Career,
    tally: FightTally,
    result: ZoneResult | null,
    onChoose: (choice: 'training' | 'fight') => void,
  ): void {
    const isChoice = career.step === 'between';
    const next: PageButton = {
      label: result ? (result.hasPassed ? 'Pick a zone' : 'Try again') : `Fight ${career.fight}`,
      isMain: true,
      onPress: () => onChoose('fight'),
    };
    const train: PageButton = { label: 'Train, 3 rounds', onPress: () => onChoose('training') };
    const lines = this.describeTally(tally);
    if (isChoice) {
      lines.push(
        make('p', 'career-note', [
          document.createTextNode(
            `${career.wins} won so far. Win ${WINS_TO_PASS} of ${FIGHTS_PER_ZONE} to clear it. `,
          ),
          document.createTextNode(
            career.progressIn(career.style).isTrained
              ? 'Training earns fewer points.'
              : 'Training earns fewer points and teaches combination kicks.',
          ),
        ]),
      );
    } else if (result) {
      lines.push(make('p', 'career-note', this.describeResult(result)));
    }
    this.open(
      zoneOf(result?.zone ?? career.zone).name,
      result ? this.resultTitle(result) : this.fightTitle(tally, career),
      lines,
      isChoice ? [train, next] : [next],
    );
    this.body.classList.toggle('is-celebrating', result?.hasPassed === true);
  }

  private fightTitle({ kind, fight }: FightTally, career: Career): string {
    switch (kind) {
      case 'won':
        return `FIGHT ${fight} WON!`;
      case 'lost':
        return `FIGHT ${fight} LOST`;
      case 'training':
        return 'TRAINING DONE';
      case null:
        return `NEXT: FIGHT ${career.fight}`;
    }
  }

  private resultTitle({ hasPassed, opensModes }: ZoneResult): string {
    return opensModes ? 'EVERY ZONE CLEARED!' : hasPassed ? 'ZONE CLEARED!' : 'ZONE NOT CLEARED';
  }

  private describeResult({ wins, hasPassed, opensModes }: ZoneResult): string {
    const score = `You won ${wins} of ${FIGHTS_PER_ZONE} fights.`;
    if (opensModes) {
      return `${score} 1v1, Boxing, Training and Horde are open now, and you can fight in any zone again.`;
    }
    return hasPassed ? score : `${score} It takes ${WINS_TO_PASS}. You keep everything you earned.`;
  }

  private describeTally({ kind, points, powers, skill, moves }: FightTally): HTMLElement[] {
    if (kind === null) {
      return [];
    }
    const line = (label: string, value: string): HTMLElement[] => [make('dt', '', label), make('dd', '', value)];
    const grown = SKILLS.filter(({ id }) => powers[id] > 0).map(({ id, label }) => `${label} +${powers[id]}`);
    return [
      make('dl', 'career-tally', [
        ...line('Points earned', String(points)),
        ...line('Power', list(grown) || 'None'),
        ...line('Skill', skill > 0 ? `+${skill}` : 'None'),
        ...line('New moves', list(moves.map(moveName)) || 'None'),
      ]),
    ];
  }

  /** What spending points just led to: a power that can be felt, or new moves. */
  public showGains(career: Career, { steps, moves }: Gains, onDone: () => void): void {
    const { style } = career;
    const powers = steps.map(({ stat, isPlus }, i) => {
      const { label } = SKILLS.find(({ id }) => id === stat)!;
      const line = make('div', `career-gain${isPlus ? ' is-plus' : ''}`, [
        make('strong', '', isPlus ? `${label} +` : label),
        make('span', '', isPlus ? 'A whole plus!' : 'You can feel it now'),
      ]);
      line.style.setProperty('--delay', `${i * 0.15}s`);
      return line;
    });
    const lessons = moves.map((move) =>
      make('div', 'career-move', [make('strong', '', moveName(move)), make('span', '', howTo(style, move))]),
    );
    const body = [
      ...(powers.length > 0 ? [make('div', 'career-gains', powers)] : []),
      ...(moves.length > 0
        ? [
            make('p', 'career-note', `Your ${STYLES[style].label} is now level ${styleLevel(career.learnedIn(style))}.`),
            make('div', 'career-moves', lessons),
          ]
        : []),
    ];
    this.open(
      STYLES[style].label,
      moves.length > 0 ? 'NEW MOVES!' : 'STRONGER!',
      body,
      [{ label: 'Go on', isMain: true, onPress: onDone }],
    );
  }

  /** Before a zone: which style to use for all of it. */
  public showStyles(career: Career, onPick: (style: FightingStyle) => void): void {
    let picked = career.style;
    const summary = make('p', 'career-note career-note--summary');
    const cards = STYLE_IDS.map((id) => {
      const isKnown = career.progressIn(id).isKnown;
      const card = make('button', 'sketch-btn choice style-card', [
        make('strong', '', STYLES[id].label),
        make('span', '', isKnown ? levelText(career, id) : 'Learn it'),
      ]) as HTMLButtonElement;
      card.type = 'button';
      card.dataset.careerStyle = id;
      card.addEventListener('click', () => {
        picked = id;
        render();
      });
      return card;
    });
    const render = (): void => {
      for (const card of cards) {
        card.setAttribute('aria-pressed', String(card.dataset.careerStyle === picked));
      }
      summary.textContent = STYLES[picked].summary;
    };
    render();
    this.open(
      zoneOf(career.zone).name,
      'PICK A STYLE',
      [make('div', 'style-choices', cards), summary],
      [{ label: 'Start', isMain: true, onPress: () => onPick(picked) }],
    );
  }

  /** Where to fight next. Every zone is open, cleared or not. */
  public showZones(career: Career, onPick: (zone: ZoneId) => void, onMenu: () => void): void {
    const buttons = ZONES.map(({ id, name, about }) => {
      const best = career.bestIn(id);
      const isCleared = career.hasCleared(id);
      const status = isCleared
        ? `Cleared, best ${best} of ${FIGHTS_PER_ZONE}`
        : best > 0
          ? `Best ${best} of ${FIGHTS_PER_ZONE}`
          : 'New';
      const button = make('button', `sketch-btn choice zone-card${isCleared ? ' is-cleared' : ''}`, [
        make('strong', '', name),
        make('span', 'zone-card__about', about),
        make('span', 'zone-card__status', status),
      ]) as HTMLButtonElement;
      button.type = 'button';
      button.dataset.zone = id;
      button.addEventListener('click', () => this.leave(() => onPick(id)));
      return button;
    });
    this.open(
      career.isNew ? 'Your first fights' : 'Where next?',
      'PICK A ZONE',
      [
        make('div', 'zone-choices', buttons),
        make(
          'p',
          'career-note',
          career.isNew
            ? `You start as a street fighter. Win ${WINS_TO_PASS} of ${FIGHTS_PER_ZONE} fights to clear a zone.`
            : 'Opponents match your power wherever you go. Zones you cleared can be fought again with your new moves.',
        ),
      ],
      [{ label: career.areModesOpen ? 'Other modes' : 'Menu', onPress: onMenu }],
    );
  }

  private open(
    kicker: string,
    title: string,
    body: readonly HTMLElement[],
    buttons: readonly PageButton[],
  ): void {
    this.kicker.textContent = kicker;
    this.title.textContent = title;
    this.body.classList.remove('is-celebrating');
    this.body.replaceChildren(...body);
    this.actions.replaceChildren(
      ...buttons.map(({ label, isMain, onPress }) => {
        const button = make('button', `sketch-btn${isMain ? ' sketch-btn--cta' : ''}`, label) as HTMLButtonElement;
        button.type = 'button';
        button.addEventListener('click', () => this.leave(onPress));
        return button;
      }),
    );
    this.modal.hidden = false;
    this.modal.querySelector('.notebook-sheet')!.scrollTop = 0;
  }

  /** Closes the page before answering, because the answer may open the next one. */
  private leave(answer: () => void): void {
    this.modal.hidden = true;
    answer();
  }
}
