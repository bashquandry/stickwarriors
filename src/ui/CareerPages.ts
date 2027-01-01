import {
  FIGHTS_PER_LEVEL,
  howTo,
  LEVELS,
  moveName,
  styleLevel,
  WINS_TO_PASS,
} from '../data/career';
import { themeOf } from '../data/places';
import { emptyStats } from '../data/gameDesign';
import { STYLE_IDS, STYLES } from '../data/styles';
import type { Career, Gains, LevelResult } from '../progression/Career';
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

/** A level by number, and by where it is set if it has a theme. */
export function levelName(level: number): string {
  const theme = themeOf(level);
  return theme ? `Level ${level}, ${theme.name}` : `Level ${level}`;
}

/** "Level 2", how far the player is in a style. */
export function levelText(career: Career, style: FightingStyle): string {
  return `Level ${styleLevel(career.learnedIn(style))}`;
}

const list = (words: readonly string[]): string => words.join(', ');

/** The pages around the fights of a level. Only one is open at a time, in one sheet. */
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
    result: LevelResult | null,
    onChoose: (choice: 'training' | 'fight') => void,
  ): void {
    const isChoice = career.step === 'between';
    const next: PageButton = {
      label: result ? 'Go on' : `Fight ${career.fight}`,
      isMain: true,
      onPress: () => onChoose('fight'),
    };
    const train: PageButton = { label: 'Train, 3 rounds', onPress: () => onChoose('training') };
    const lines = this.describeTally(tally);
    if (isChoice) {
      lines.push(
        make('p', 'career-note', [
          document.createTextNode(
            `${career.wins} won so far. Win ${WINS_TO_PASS} of ${FIGHTS_PER_LEVEL} to move up. `,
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
      levelName(result?.level ?? career.level),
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

  private resultTitle({ level, hasPassed, isGameBeaten }: LevelResult): string {
    return isGameBeaten ? `YOU BEAT ALL ${LEVELS} LEVELS!` : hasPassed ? `LEVEL ${level} CLEARED!` : `LEVEL ${level} NOT CLEARED`;
  }

  private describeResult({ wins, hasPassed, isGameBeaten }: LevelResult): string {
    const score = `You won ${wins} of ${FIGHTS_PER_LEVEL} fights.`;
    if (isGameBeaten) {
      return `${score} 1v1, Boxing, Training and Horde are open now, and you can play any level again.`;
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

  /** Before a level: which style to use for all of it. */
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
      `Level ${career.level}`,
      'PICK A STYLE',
      [make('div', 'style-choices', cards), summary],
      [{ label: 'Start', isMain: true, onPress: () => onPick(picked) }],
    );
  }

  /** Once every level has been beaten: which one to play again. */
  public showLevels(career: Career, onPick: (level: number) => void, onMenu: () => void): void {
    const buttons = Array.from({ length: LEVELS }, (_, i) => {
      const level = i + 1;
      const theme = themeOf(level);
      const button = make('button', 'sketch-btn choice level-card', [
        make('strong', '', String(level)),
        ...(theme ? [make('span', 'level-card__theme', theme.name)] : []),
        make('span', '', `${career.bestIn(level)} of ${FIGHTS_PER_LEVEL} won`),
      ]) as HTMLButtonElement;
      button.type = 'button';
      button.dataset.level = String(level);
      button.addEventListener('click', () => this.leave(() => onPick(level)));
      return button;
    });
    this.open(
      'Play again',
      'PICK A LEVEL',
      [
        make('div', 'level-choices', buttons),
        make('p', 'career-note', 'Win more of its fights, or learn another style. Only power slots you left empty there can be filled.'),
      ],
      [{ label: 'Other modes', onPress: onMenu }],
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
