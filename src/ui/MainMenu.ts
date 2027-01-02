import type { SparringMode } from '../ai/SparringAI';
import { XBOX_NAMES, type ButtonNames } from '../input/gamepad';
import { BAR_SLOTS, FIGHTS_PER_ZONE, WINS_TO_PASS } from '../data/career';
import { AVATAR_SWATCHES } from '../data/gameDesign';
import { ZONES, zoneOf } from '../data/places';
import { MAPPED_BUTTONS, PAD_ACTIONS, type MappedButton, type PadAction } from '../data/padButtons';
import { RECORDED_STYLE_IDS, STYLE_IDS, STYLES } from '../data/styles';
import type { PlayerProfile } from '../progression/PlayerProfile';
import type { AvatarAppearance, FightingStyle, GameMode, HeadAccessory } from '../types';
import { element, make } from './dom';
import { levelText } from './CareerPages';
import { plusMarks, SKILLS, slotMeter } from './skillMeter';

export interface MainMenuCallbacks {
  onStartMode: (mode: GameMode) => void;
  /** The player asked for a new fight in the mode they are already in. */
  onStartOver: () => void;
  onChangeAppearance: (patch: Partial<AvatarAppearance>) => void;
  onChangeStyle: (style: FightingStyle) => void;
  onChangeSparringMode: (mode: SparringMode) => void;
  onShowSticks: (isShown: boolean) => void;
  /** Draws the player's fighter as they look now. */
  drawFighter: (canvas: HTMLCanvasElement) => void;
  /** The menu was opened or closed. */
  onToggle: () => void;
}

const PAD_ACTION_LABELS: Readonly<Record<PadAction, string>> = {
  jump: 'Jump',
  hit: 'Hit',
  kick: 'Kick',
  grab: 'Grab',
  dodge: 'Dodge',
  block: 'Block',
  combo: 'Combo',
  none: 'Nothing',
};

/** The menu: one page each to change the fighter, pick a fight, see stats and change settings. */
export class MainMenu {
  private readonly profile: PlayerProfile;
  private readonly callbacks: MainMenuCallbacks;
  private readonly modal = element('menu-modal');
  private readonly startButton = element<HTMLButtonElement>('btn-start-fight');
  private readonly status = element('menu-status');
  private readonly listeners = new AbortController();

  private currentMode: GameMode = 'career';
  private pickedMode: GameMode = 'career';
  private sparringMode: SparringMode | null = null;
  private padNames: ButtonNames | null = null;
  /** True when the menu opened by itself, before any fight. */
  private isWelcome = false;

  public constructor(profile: PlayerProfile, callbacks: MainMenuCallbacks) {
    this.profile = profile;
    this.callbacks = callbacks;
    this.modal.hidden = true;
    this.addChoices();

    const { signal } = this.listeners;
    this.modal.addEventListener('click', (e) => this.handleClick(e.target as Element), { signal });
    element('btn-close-menu').addEventListener('click', () => this.close(), { signal });
    this.startButton.addEventListener('click', () => this.startFight(), { signal });
  }

  public get isOpen(): boolean {
    return !this.modal.hidden;
  }

  public open(isWelcome = false): void {
    this.isWelcome = isWelcome;
    this.pickedMode = this.currentMode;
    this.showPage('fight');
    this.modal.hidden = false;
    this.render();
    this.callbacks.onToggle();
  }

  public close(): void {
    if (!this.isOpen) {
      return;
    }
    this.modal.hidden = true;
    this.callbacks.onToggle();
  }

  public destroy(): void {
    this.listeners.abort();
  }

  public setMode(mode: GameMode): void {
    this.currentMode = mode;
    this.pickedMode = mode;
  }

  /** Where the fight stands, such as the round and score. */
  public setStatus(text: string): void {
    this.status.textContent = text;
  }

  /** @param mode How the computer opponent acts, or null in modes where it can't be chosen. */
  public setSparringMode(mode: SparringMode | null): void {
    this.sparringMode = mode;
    if (this.isOpen) {
      this.render();
    }
  }

  /** Shows the controller settings, by the names printed on it. Without one they are hidden. */
  public setGamepadButtons(names: ButtonNames | null): void {
    this.padNames = names;
    this.renderPadButtons();
  }

  private renderPadButtons(): void {
    const { padLayout } = this.profile;
    const names = this.padNames ?? XBOX_NAMES;
    element('controls-pad').hidden = this.padNames === null;
    element('controls-keys').hidden = this.padNames !== null;
    element('controls-pad-list').replaceChildren(
      ...PAD_ACTIONS.filter((action) => action !== 'none').flatMap((action) => {
        const buttons = MAPPED_BUTTONS.filter((button) => padLayout[button] === action);
        return buttons.length === 0
          ? []
          : [
              make('span', '', [
                make('b', '', buttons.map((button) => names[button]).join(', ')),
                document.createTextNode(` ${PAD_ACTION_LABELS[action].toLowerCase()}`),
              ]),
            ];
      }),
    );
    // The buttons stay in place, so the one a controller has selected stays selected
    for (const choice of element('pad-choices').querySelectorAll<HTMLElement>('[data-pad]')) {
      const button = choice.dataset.pad as MappedButton;
      choice.replaceChildren(
        make('span', 'pad-choice__name', names[button]),
        make('strong', '', PAD_ACTION_LABELS[padLayout[button]]),
      );
    }
  }

  private changePadButton(button: MappedButton): void {
    const next = PAD_ACTIONS.indexOf(this.profile.padLayout[button]) + 1;
    this.profile.setPadButton(button, PAD_ACTIONS[next % PAD_ACTIONS.length]);
  }

  private addChoices(): void {
    element('style-choices').replaceChildren(
      ...STYLE_IDS.map((id) => {
        const button = make('button', 'sketch-btn choice', STYLES[id].label) as HTMLButtonElement;
        button.type = 'button';
        button.dataset.style = id;
        return button;
      }),
    );
    element('pad-choices').replaceChildren(
      ...MAPPED_BUTTONS.map((id) => {
        const button = make('button', 'sketch-btn pad-choice') as HTMLButtonElement;
        button.type = 'button';
        button.dataset.pad = id;
        return button;
      }),
    );
    element('ink-choices').replaceChildren(
      ...AVATAR_SWATCHES.map(({ id, label, cssColor }) => {
        const button = make('button', 'ink-choice') as HTMLButtonElement;
        button.type = 'button';
        button.dataset.ink = id;
        button.style.setProperty('--ink', cssColor);
        button.setAttribute('aria-label', label);
        return button;
      }),
    );
  }

  private handleClick(target: Element): void {
    if (target === this.modal) {
      this.close();
      return;
    }
    const button = target.closest<HTMLButtonElement>('button');
    const { page, mode, style, ink, head, headgear, armor, sparring, sticks, pad } =
      button?.dataset ?? {};
    if (page) {
      this.showPage(page);
    } else if (mode) {
      this.pickedMode = mode as GameMode;
    } else if (style) {
      this.callbacks.onChangeStyle(style as FightingStyle);
    } else if (ink) {
      const swatch = AVATAR_SWATCHES.find(({ id }) => id === ink);
      if (swatch) {
        const { inkColor, accentColor } = swatch;
        this.callbacks.onChangeAppearance({ inkColor, accentColor });
      }
    } else if (head) {
      this.callbacks.onChangeAppearance({ headSolid: head === 'solid' });
    } else if (headgear) {
      this.callbacks.onChangeAppearance({ headAccessory: headgear as HeadAccessory });
    } else if (armor) {
      this.callbacks.onChangeAppearance({ hasArmor: armor === 'on' });
    } else if (sparring) {
      this.callbacks.onChangeSparringMode(sparring as SparringMode);
    } else if (sticks) {
      this.callbacks.onShowSticks(sticks === 'on');
    } else if (pad === 'reset') {
      this.profile.resetPadLayout();
    } else if (pad) {
      this.changePadButton(pad as MappedButton);
    } else {
      return;
    }
    this.render();
  }

  private startFight(): void {
    this.close();
    if (this.pickedMode === this.currentMode) {
      this.callbacks.onStartOver();
    } else {
      this.callbacks.onStartMode(this.pickedMode);
    }
  }

  private showPage(name: string): void {
    for (const page of this.modal.querySelectorAll<HTMLElement>('[data-menu-page]')) {
      page.hidden = page.dataset.menuPage !== name;
    }
    for (const tab of this.modal.querySelectorAll<HTMLElement>('[role="tab"]')) {
      // The buttons page is part of Settings
      const page = name === 'buttons' ? 'settings' : name;
      tab.setAttribute('aria-selected', String(tab.dataset.page === page));
    }
  }

  private render(): void {
    const { appearance, style, showSticks } = this.profile;
    const ink = AVATAR_SWATCHES.find(({ inkColor }) => inkColor === appearance.inkColor);
    this.mark('mode', this.pickedMode);
    for (const button of this.modal.querySelectorAll<HTMLButtonElement>('button[data-mode]')) {
      button.disabled = !this.profile.isModeOpen(button.dataset.mode as GameMode);
    }
    for (const button of element('style-choices').querySelectorAll<HTMLButtonElement>('[data-style]')) {
      button.disabled =
        this.pickedMode !== 'online' && !this.profile.isStyleOpen(button.dataset.style as FightingStyle);
    }
    element('style-setting').hidden = this.pickedMode === 'boxing' || this.pickedMode === 'career';
    element('career-progress').hidden = this.pickedMode !== 'career';
    this.renderCareer();
    element('boxing-rules').hidden = this.pickedMode !== 'boxing';
    this.mark('style', style);
    this.mark('ink', ink?.id);
    this.mark('head', appearance.headSolid ? 'solid' : 'hollow');
    this.mark('headgear', appearance.headAccessory);
    this.mark('armor', appearance.hasArmor ? 'on' : 'off');
    this.mark('sticks', showSticks ? 'on' : 'off');
    this.mark('sparring', this.sparringMode ?? undefined);
    element('sparring-setting').hidden = this.sparringMode === null;

    const isCurrent = this.pickedMode === this.currentMode && !this.isWelcome;
    this.startButton.textContent = !isCurrent ? 'Fight!' : this.currentMode === 'career' ? 'Keep going' : 'Start over';
    // An online match can only start over if both players agree, on its result page
    this.startButton.disabled = isCurrent && this.currentMode === 'online';
    this.status.hidden = this.isWelcome;

    this.callbacks.drawFighter(element<HTMLCanvasElement>('fighter-portrait'));
    this.renderStats();
    this.renderPadButtons();
  }

  /** Highlights the chosen button of a group. */
  private mark(group: string, value: string | undefined): void {
    for (const button of this.modal.querySelectorAll<HTMLElement>(`[data-${group}]`)) {
      button.setAttribute('aria-pressed', String(button.dataset[group] === value));
    }
  }

  /** How far the player has come, shown in place of the style, which each zone asks for. */
  private renderCareer(): void {
    const { career } = this.profile;
    const isBetweenZones = career.step === 'pick_zone';
    element('career-zones').replaceChildren(
      ...ZONES.map(({ id, name }) => {
        const step = make('span', 'zone-steps__step', name);
        const isCleared = career.hasCleared(id);
        const isCurrent = !isBetweenZones && id === career.zone;
        step.classList.toggle('is-done', isCleared);
        step.classList.toggle('is-current', isCurrent);
        step.setAttribute('aria-label', `${name}${isCleared ? ', cleared' : ''}${isCurrent ? ', fighting here now' : ''}`);
        return step;
      }),
    );
    const style = career.step === 'pick_style' ? '' : `, ${STYLES[career.style].label}`;
    element('career-progress-text').textContent = career.isNew
      ? `You start as a street fighter. Win ${WINS_TO_PASS} of ${FIGHTS_PER_ZONE} fights to clear a zone.`
      : isBetweenZones
        ? 'Pick any zone to fight in next.'
        : `${zoneOf(career.zone).name}${style}: fight ${career.fight} of ${FIGHTS_PER_ZONE}, ${career.wins} won`;
    element('modes-note').hidden = this.profile.isModeOpen('arena');
  }

  private renderStats(): void {
    const { profile } = this;
    const { record } = profile;
    const total = profile.totalFights;
    const tile = (label: string, value: string): HTMLElement =>
      make('div', 'stat-tile', [make('strong', 'stat-tile__value', value), make('span', '', label)]);
    element('stat-tiles').replaceChildren(
      tile('Zones cleared', `${ZONES.filter(({ id }) => profile.career.hasCleared(id)).length}/${ZONES.length}`),
      tile('Fights won', `${total.won}/${total.fought}`),
      tile('Best wave', String(record.bestWave)),
      tile('Horde K.O.s', String(record.knockouts)),
    );

    const { career } = profile;
    element('stat-styles').replaceChildren(
      ...RECORDED_STYLE_IDS.map((id) => {
        const learned =
          id === 'boxing'
            ? make('span', 'stat-line__note', '')
            : make('span', 'stat-line__note', career.progressIn(id).isKnown ? levelText(career, id) : 'Not learned yet');
        return make('div', 'stat-line', [
          make('span', 'stat-line__name', STYLES[id].label),
          learned,
          make('strong', 'stat-line__value', String(record.styles[id].won)),
        ]);
      }),
    );
    element('stat-skills').replaceChildren(
      ...SKILLS.map(({ id, label }) =>
        make('div', 'stat-line', [
          make('span', 'stat-line__name', label + plusMarks(career.powers[id])),
          slotMeter(career.powers[id] % BAR_SLOTS, 0, BAR_SLOTS),
        ]),
      ),
    );
  }
}
