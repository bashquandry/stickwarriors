import { gamepadReader, type PadButton, type PadFrame, type StickPosition } from './gamepad';
import { StickPushReader } from './stickPush';
import {
  GAMEPAD,
  HOLD_STICK_ZONES,
  LEFT_STICK,
  RIGHT_STICK,
  RIGHT_STICK_ZONES,
  findStickZone,
  type LeftStickFeel,
  type StickFeel,
  type StickZone,
} from './stickConfig';
import type Phaser from 'phaser';
import type { SparringMode } from '../ai/SparringAI';
import { SPECIAL_COST } from '../data/gameDesign';
import { MAPPED_BUTTONS, type PadAction } from '../data/padButtons';
import type { PlayerProfile } from '../progression/PlayerProfile';
import type { GameMode, InputState, RightStickSector } from '../types';
import { make } from '../ui/dom';
import { GamepadMenu } from '../ui/GamepadMenu';
import { MainMenu, type MainMenuCallbacks } from '../ui/MainMenu';
import { CareerPages } from '../ui/CareerPages';
import { SkillPointsPage, type SkillPointsPrompt } from '../ui/SkillPointsPage';

export interface PlaceBox {
  label: string;
  value?: number;
}

export interface HudSnapshot {
  p1Style: string;
  p1Rank: string;
  p1Hp: number;
  p1MaxHp: number;
  p1Stamina: number;
  p1Combo: number;
  p1CombatPoints: number;
  p1StoredSpecials: number;
  p1SpecialReady: boolean;
  p1SpeedBoostMs: number;
  p1Hobbles: string[];
  /** False when there is no opponent to show, such as between waves. */
  p2Visible: boolean;
  p2Style: string;
  p2Rank: string;
  p2Hp: number;
  p2MaxHp: number;
  p2Stamina: number;
  p2Combo: number;
  p2CombatPoints: number;
  p2StoredSpecials: number;
  p2Hobbles: string[];
  roundText: string;
  /** The small boxes at the top center, such as level, fight and round. */
  place: readonly PlaceBox[];
  bannerText: string;
}

export type HudCallbacks = Omit<MainMenuCallbacks, 'onShowSticks' | 'onToggle'>;

export interface HordeResult {
  /** The wave the player fell on. */
  wave: number;
  wavesCleared: number;
  knockouts: number;
}

interface HudDomRefs {
  p1Style: HTMLElement | null;
  p1Rank: HTMLElement | null;
  p2Tag: HTMLElement | null;
  p2Style: HTMLElement | null;
  p2Rank: HTMLElement | null;

  p1CircleHud: HTMLElement | null;
  p1HpRing: SVGCircleElement | null;
  p1CpRing: SVGCircleElement | null;
  p1HpText: HTMLElement | null;
  p1SpecialsStars: HTMLElement | null;
  p1StatusRow: HTMLElement | null;
  p1Combo: HTMLElement | null;


  p2CircleHud: HTMLElement | null;
  p2HpRing: SVGCircleElement | null;
  p2CpRing: SVGCircleElement | null;
  p2HpText: HTMLElement | null;
  p2SpecialsStars: HTMLElement | null;
  p2StatusRow: HTMLElement | null;
  p2Combo: HTMLElement | null;

  roundBanner: HTMLElement | null;
  roundBannerText: HTMLElement | null;

  fightPlace: HTMLElement | null;
  waveCounter: HTMLElement | null;
  waveNumber: HTMLElement | null;
  waveLeft: HTMLElement | null;

  notebookToast: HTMLElement | null;
  notebookToastText: HTMLElement | null;

  btnBottomMenu: HTMLButtonElement | null;

  touchControls: HTMLElement | null;
  leftTouchZone: HTMLElement | null;
  rightTouchZone: HTMLElement | null;
  leftThumbPad: HTMLElement | null;
  leftThumbNub: HTMLElement | null;

  rightCombatStick: HTMLElement | null;
  rightStickNub: HTMLElement | null;
  rightStickActiveWedge: SVGPathElement | null;
  rightSpecialHoldArc: SVGPathElement | null;

  /** Run by OnlineLobby. */
  onlineModal: HTMLElement | null;



  hordeModal: HTMLElement | null;
  hordeResultTitle: HTMLElement | null;
  hordeWavesCleared: HTMLElement | null;
  hordeKnockouts: HTMLElement | null;
  hordeTally: SVGPathElement | null;
  btnHordeRetry: HTMLButtonElement | null;
  btnHordeLeave: HTMLButtonElement | null;
}

interface HudRenderCache {
  p1Style: string;
  p1Rank: string;
  p2Style: string;
  p2Rank: string;

  p1HpText: string;
  p1HpOffset: string;
  p1LowHp: boolean;
  p1CpOffset: string;
  p1SpecialReady: boolean;
  p1SpecialsText: string;
  p1HasSpecials: boolean;
  p1StatusKey: string;
  p1ComboText: string;
  p1ComboVisible: boolean;

  p2Visible: boolean;
  p2HpText: string;
  p2HpOffset: string;
  p2LowHp: boolean;
  p2CpOffset: string;
  p2SpecialReady: boolean;
  p2SpecialsText: string;
  p2HasSpecials: boolean;
  p2StatusKey: string;
  p2ComboText: string;
  p2ComboVisible: boolean;

  waveText: string;
  waveLeftText: string;
  roundText: string;
  /** Null until the first time, so that boxes left by another mode are cleared. */
  placeText: string | null;
  bannerText: string;
  bannerVisible: boolean;
}

const HP_RING_CIRCUMFERENCE = 2 * Math.PI * 22;
const CP_RING_CIRCUMFERENCE = 2 * Math.PI * 16.5;

const QUICK_DODGE_TAP_MS = 180;
const TOAST_DURATION_MS = 2450;

/** The fixed center and radius of an on-screen stick, in screen pixels. */
interface StickOrigin {
  x: number;
  y: number;
  radius: number;
}

const PREVENT_DEFAULT_CODES = new Set<string>([
  'Space',
  'ControlLeft',
  'ControlRight',
  'ArrowUp',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
]);

function createNeutralInputState(): InputState {
  return {
    moveX: 0,
    aimY: 0,
    jumpJustPressed: false,
    crouchHeld: false,
    punchJustPressed: false,
    kickJustPressed: false,
    dodgeJustPressed: false,
    specialJustPressed: false,
    blockHeld: false,
    rightStickAttack: null,
    downDiagonalJustPressed: false,
    specialHoldProgress: 0,
  };
}

function isLeftHitSector(sector: RightStickSector): boolean {
  return (
    sector === 'uppercut' ||
    sector === 'hook' ||
    sector === 'elbow' ||
    sector === 'straight_punch' ||
    sector === 'body_shot' ||
    sector === 'low_punch'
  );
}

function describeAnnularWedge(
  rIn: number,
  rOut: number,
  startDeg: number,
  endDeg: number,
): string {
  const rad0 = (startDeg * Math.PI) / 180;
  const rad1 = (endDeg * Math.PI) / 180;

  const x0Out = (rOut * Math.cos(rad0)).toFixed(2);
  const y0Out = (rOut * Math.sin(rad0)).toFixed(2);
  const x1Out = (rOut * Math.cos(rad1)).toFixed(2);
  const y1Out = (rOut * Math.sin(rad1)).toFixed(2);

  const x1In = (rIn * Math.cos(rad1)).toFixed(2);
  const y1In = (rIn * Math.sin(rad1)).toFixed(2);
  const x0In = (rIn * Math.cos(rad0)).toFixed(2);
  const y0In = (rIn * Math.sin(rad0)).toFixed(2);

  return `M ${x0Out} ${y0Out} A ${rOut} ${rOut} 0 0 1 ${x1Out} ${y1Out} L ${x1In} ${y1In} A ${rIn} ${rIn} 0 0 0 ${x0In} ${y0In} Z`;
}

function resolveKeyCode(e: KeyboardEvent): string {
  if (e.code) {
    return e.code;
  }
  switch (e.key) {
    case 'a':
    case 'A':
      return 'KeyA';
    case 'd':
    case 'D':
      return 'KeyD';
    case 'w':
    case 'W':
      return 'KeyW';
    case 's':
    case 'S':
      return 'KeyS';
    case 'j':
    case 'J':
      return 'KeyJ';
    case 'u':
    case 'U':
      return 'KeyU';
    case 'y':
    case 'Y':
      return 'KeyY';
    case 'k':
    case 'K':
      return 'KeyK';
    case 'o':
    case 'O':
      return 'KeyO';
    case 'm':
    case 'M':
      return 'KeyM';
    case 'n':
    case 'N':
      return 'KeyN';
    case 'l':
    case 'L':
      return 'KeyL';
    case 'g':
    case 'G':
      return 'KeyG';
    case 'i':
    case 'I':
      return 'KeyI';
    case 'f':
    case 'F':
      return 'KeyF';
    case 'q':
    case 'Q':
      return 'KeyQ';
    case ' ':
      return 'Space';
    case 'Control':
      return 'ControlLeft';
    case 'Escape':
    case 'Esc':
      return 'Escape';
    default:
      return e.key;
  }
}

function isEditableElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) {
    return false;
  }
  const tag = target.tagName;
  return (
    tag === 'INPUT' ||
    tag === 'TEXTAREA' ||
    tag === 'SELECT' ||
    target.isContentEditable
  );
}

function normalizeStatusBadgeLabel(raw: string): string {
  const upper = raw.trim().toUpperCase().replace(/_/g, ' ');
  if (upper === 'ARM HURT') {
    return 'ARM NUMB';
  }
  if (upper === 'SLOW REACT') {
    return 'SLOW';
  }
  if (upper === 'STUNNED') {
    return 'STUN';
  }
  return upper;
}

const TALLY_LIMIT = 100;

/** Draws a count as school-notebook tally marks: four strokes, then a fifth across them. */
function tallyMarks(count: number): { path: string; width: number; height: number } {
  const groupsPerRow = 10;
  const shown = Math.min(count, TALLY_LIMIT);
  // A small, repeatable wobble so no two strokes match
  const wobble = (i: number): number => ((i * 7919) % 5) - 2;
  let path = '';
  for (let i = 0; i < shown; i++) {
    const group = Math.floor(i / 5);
    const x = 4 + (group % groupsPerRow) * 34;
    const y = 4 + Math.floor(group / groupsPerRow) * 28;
    if (i % 5 === 4) {
      path += `M${x - 3} ${y + 16 + wobble(i)}L${x + 23} ${y + 3 + wobble(i + 3)}`;
    } else {
      const strokeX = x + (i % 5) * 6;
      path += `M${strokeX + wobble(i) * 0.6} ${y + wobble(i + 1) * 0.6}L${strokeX + wobble(i + 2) * 0.6} ${y + 20}`;
    }
  }
  const groups = Math.ceil(shown / 5);
  return {
    path,
    width: Math.min(groups, groupsPerRow) * 34,
    height: Math.max(1, Math.ceil(groups / groupsPerRow)) * 28,
  };
}

/**
 * Dual-stick radial input controller, compact top circular gauges bridge,
 * and the way into the menu and Skill points pages.
 */
export class InputController {
  private readonly scene: Phaser.Scene;
  private readonly profile: PlayerProfile;
  private readonly callbacks: HudCallbacks;
  private readonly menu: MainMenu;
  /** The pages around the fights of a level. */
  public readonly career = new CareerPages();
  private readonly skillPoints = new SkillPointsPage();
  private readonly gamepadMenu = new GamepadMenu();
  private readonly dom: HudDomRefs;
  private readonly cache: HudRenderCache;

  private destroyed = false;

  // Modal & toast state
  private hordeModalOpen = false;
  private toastTimerId: number | null = null;

  // Keyboard continuous state
  private readonly leftKeysHeld = new Set<string>();
  private readonly rightKeysHeld = new Set<string>();
  private readonly upKeysHeld = new Set<string>();
  private readonly downKeysHeld = new Set<string>();
  private readonly ctrlKeysHeld = new Set<string>();
  private lastHorizontalDir: -1 | 1 = 1;

  private keyLHeld = false;
  private keyLDownAt = 0;
  private keyLDodgedOnPress = false;
  private kbDownDiagLatchedSign: -1 | 0 | 1 = 0;

  // Keyboard one-frame edge triggers
  private kbJumpQueued = false;
  private kbPunchQueued = false;
  private kbKickQueued = false;
  private kbDodgeQueued = false;
  private kbSpecialQueued = false;
  private kbSectorQueued: RightStickSector | null = null;
  private kbDownDiagQueued = false;

  // Sticks now pushed by a plugged-in controller. A thumb on the screen takes over from it.
  private isPadOnLeft = false;
  private isPadOnRight = false;
  private padBlockHeld = false;
  private isHolding = false;
  /** Set when a hold ends with the stick still pushed, so its last push isn't also an attack. */
  private isPadPushSpent = false;
  private readonly padPush = new StickPushReader();

  // Left Control Stick state (isolated by pointerId)
  private leftPadPointerId: number | null = null;
  private touchMoveX = 0;
  private touchAimY = 0;
  private touchCrouchHeld = false;
  private touchUpFlickLatched = false;
  private touchDownDiagLatchedSign: -1 | 0 | 1 = 0;

  // Right Control Stick state (isolated by pointerId)
  private rightStickPointerId: number | null = null;
  private leftStickOrigin: StickOrigin | null = null;
  private rightStickOrigin: StickOrigin | null = null;
  private rightZone: StickZone | null = null;
  private grabQueued = false;

  /** When the current touch began, or null once it can no longer be a tap. */
  private rightTapStartMs: number | null = null;
  private rightStickArmedFromInner = true;
  private rightStickCurrentSector: RightStickSector | null = null;
  private rightStickLastFiredSector: RightStickSector | null = null;
  private rightStickLastFireAtMs = 0;
  private rightInSpecialWedge = false;
  private rightSpecialHoldMs = 0;
  private rightSpecialLastTickMs = 0;
  private rightSpecialFiredThisHold = false;

  // Touch one-frame edge triggers
  private touchJumpQueued = false;
  private touchPunchQueued = false;
  private touchKickQueued = false;
  private touchDodgeQueued = false;
  private touchSpecialQueued = false;
  private touchSectorQueued: RightStickSector | null = null;
  private touchDownDiagQueued = false;

  // Bound DOM listeners for clean teardown
  private readonly onKeyDownBound: (e: KeyboardEvent) => void;
  private readonly onKeyUpBound: (e: KeyboardEvent) => void;
  private readonly onWindowBlurBound: () => void;
  private readonly onWindowPointerMoveBound: (e: PointerEvent) => void;
  private readonly onWindowPointerUpBound: (e: PointerEvent) => void;
  private readonly onWindowPointerCancelBound: (e: PointerEvent) => void;
  private readonly onContextMenuBound: (e: MouseEvent) => void;

  private readonly onLeftPadPointerDownBound: (e: PointerEvent) => void;
  private readonly onRightStickPointerDownBound: (e: PointerEvent) => void;

  private readonly onMenuBtnClickBound: (e: MouseEvent) => void;

  private readonly onHordeRetryClickBound: (e: MouseEvent) => void;
  private readonly onHordeLeaveClickBound: (e: MouseEvent) => void;

  private readonly onSceneDestroyBound: () => void;

  constructor(scene: Phaser.Scene, profile: PlayerProfile, callbacks: HudCallbacks) {
    this.scene = scene;
    this.profile = profile;
    this.callbacks = callbacks;
    this.menu = new MainMenu(profile, {
      ...callbacks,
      onShowSticks: (isShown) => this.showSticks(isShown),
      onToggle: () => this.resetAllInputs(),
    });

    this.dom = {
      p1Style: document.getElementById('p1-style'),
      p1Rank: document.getElementById('p1-rank'),
      p2Tag: document.getElementById('p2-tag'),
      p2Style: document.getElementById('p2-style'),
      p2Rank: document.getElementById('p2-rank'),

      p1CircleHud: document.getElementById('p1-circle-hud'),
      p1HpRing: document.getElementById('p1-hp-ring') as SVGCircleElement | null,
      p1CpRing: document.getElementById('p1-cp-ring') as SVGCircleElement | null,
      p1HpText: document.getElementById('p1-hp-text'),
      p1SpecialsStars: document.getElementById('p1-specials-stars'),
      p1StatusRow: document.getElementById('p1-status-row'),
      p1Combo: document.getElementById('p1-combo'),


      p2CircleHud: document.getElementById('p2-circle-hud'),
      p2HpRing: document.getElementById('p2-hp-ring') as SVGCircleElement | null,
      p2CpRing: document.getElementById('p2-cp-ring') as SVGCircleElement | null,
      p2HpText: document.getElementById('p2-hp-text'),
      p2SpecialsStars: document.getElementById('p2-specials-stars'),
      p2StatusRow: document.getElementById('p2-status-row'),
      p2Combo: document.getElementById('p2-combo'),

      roundBanner: document.getElementById('round-banner'),
      roundBannerText: document.getElementById('round-banner-text'),

      fightPlace: document.getElementById('fight-place'),
      waveCounter: document.getElementById('wave-counter'),
      waveNumber: document.getElementById('wave-number'),
      waveLeft: document.getElementById('wave-left'),

      notebookToast: document.getElementById('notebook-toast'),
      notebookToastText: document.getElementById('notebook-toast-text'),

      btnBottomMenu: document.getElementById('btn-bottom-menu') as HTMLButtonElement | null,

      touchControls: document.getElementById('touch-controls'),
      leftTouchZone: document.getElementById('left-touch-zone'),
      rightTouchZone: document.getElementById('right-touch-zone'),
      leftThumbPad: document.getElementById('left-thumb-pad'),
      leftThumbNub: document.getElementById('left-thumb-nub'),

      rightCombatStick: document.getElementById('right-combat-stick'),
      rightStickNub: document.getElementById('right-stick-nub'),
      rightStickActiveWedge: document.getElementById(
        'right-stick-active-wedge',
      ) as SVGPathElement | null,
      rightSpecialHoldArc: document.getElementById(
        'right-special-hold-arc',
      ) as SVGPathElement | null,

      onlineModal: document.getElementById('online-modal'),



      hordeModal: document.getElementById('horde-over-modal'),
      hordeResultTitle: document.getElementById('horde-over-title'),
      hordeWavesCleared: document.getElementById('horde-waves-cleared'),
      hordeKnockouts: document.getElementById('horde-knockouts'),
      hordeTally: document.getElementById('horde-tally') as SVGPathElement | null,
      btnHordeRetry: document.getElementById('btn-horde-retry') as HTMLButtonElement | null,
      btnHordeLeave: document.getElementById('btn-horde-leave') as HTMLButtonElement | null,
    };

    this.cache = {
      p1Style: '',
      p1Rank: '',
      p2Style: '',
      p2Rank: '',

      p1HpText: '',
      p1HpOffset: '',
      p1LowHp: false,
      p1CpOffset: '',
      p1SpecialReady: false,
      p1SpecialsText: '',
      p1HasSpecials: false,
      p1StatusKey: '',
      p1ComboText: '',
      p1ComboVisible: false,

      p2Visible: true,
      p2HpText: '',
      p2HpOffset: '',
      p2LowHp: false,
      p2CpOffset: '',
      p2SpecialReady: false,
      p2SpecialsText: '',
      p2HasSpecials: false,
      p2StatusKey: '',
      p2ComboText: '',
      p2ComboVisible: false,

      waveText: '',
      waveLeftText: '',
      roundText: '',
      placeText: null,
      bannerText: '',
      bannerVisible: false,
    };

    this.onKeyDownBound = (e: KeyboardEvent): void => this.handleKeyDown(e);
    this.onKeyUpBound = (e: KeyboardEvent): void => this.handleKeyUp(e);
    this.onWindowBlurBound = (): void => this.resetAllInputs();
    this.onWindowPointerMoveBound = (e: PointerEvent): void => this.handleWindowPointerMove(e);
    this.onWindowPointerUpBound = (e: PointerEvent): void => this.handleWindowPointerUp(e);
    this.onWindowPointerCancelBound = (e: PointerEvent): void => this.handleWindowPointerCancel(e);
    this.onContextMenuBound = (e: MouseEvent): void => e.preventDefault();

    this.onLeftPadPointerDownBound = (e: PointerEvent): void => this.handleLeftPadPointerDown(e);
    this.onRightStickPointerDownBound = (e: PointerEvent): void =>
      this.handleRightStickPointerDown(e);

    this.onMenuBtnClickBound = (e: MouseEvent): void => {
      (e.currentTarget as HTMLElement | null)?.blur();
      if (this.menu.isOpen) {
        this.menu.close();
      } else if (!this.isModalOpen()) {
        this.menu.open();
      }
    };

    this.onHordeRetryClickBound = (): void => {
      this.hideHordeResult();
      this.callbacks.onStartOver();
    };

    this.onHordeLeaveClickBound = (): void => {
      this.hideHordeResult();
      this.callbacks.onStartMode('career');
    };

    this.onSceneDestroyBound = (): void => {
      this.destroy();
    };

    // Another mode's scene may have left the page showing its own state
    this.resetHudDom();
    this.menu.setGamepadButtons(gamepadReader.buttonNames);
    this.attachListeners();
    this.syncTouchVisibilityDom();
  }

  /**
   * Returns true whenever any notebook overlay modal (menu, points, levels, Horde result or online) is open.
   */
  public isModalOpen(): boolean {
    return (
      this.menu.isOpen ||
      this.skillPoints.isOpen ||
      this.career.isOpen ||
      this.hordeModalOpen ||
      this.dom.onlineModal?.hidden === false
    );
  }

  /**
   * Polls the merged keyboard + dual radial control stick snapshot for the current frame,
   * advances the right-stick top Special hold timer and sweep cadence, then clears one-frame flags.
   */
  public poll(): InputState {
    this.updateGamepad();
    if (this.isModalOpen()) {
      this.clearQueuedEdgeTriggers();
      return createNeutralInputState();
    }

    const now = performance.now();

    // Advance Top Special hold timer (~320ms to reach 1.0)
    let specialHoldProgress = 0;
    const isRightStickHeld = this.rightStickPointerId !== null || this.isPadOnRight;
    if (isRightStickHeld && this.rightInSpecialWedge) {
      const dtMs = Math.max(0, now - this.rightSpecialLastTickMs);
      this.rightSpecialLastTickMs = now;
      this.rightSpecialHoldMs += dtMs;
      specialHoldProgress = Math.min(1, this.rightSpecialHoldMs / RIGHT_STICK.specialHoldMs);

      if (specialHoldProgress >= 1 && !this.rightSpecialFiredThisHold) {
        this.rightSpecialFiredThisHold = true;
        this.touchSpecialQueued = true;
      }
      this.syncRightSpecialArcDom(specialHoldProgress);
    }

    // Allow rolled thumb resting in a new attack sector to chain smoothly once 140ms cadence elapses
    if (
      isRightStickHeld &&
      !this.rightStickArmedFromInner &&
      this.rightStickCurrentSector !== null &&
      this.rightStickCurrentSector !== this.rightStickLastFiredSector &&
      now - this.rightStickLastFireAtMs >= RIGHT_STICK.sweepCadenceMs
    ) {
      this.fireRightStickSector(this.rightStickCurrentSector, now);
    }

    const stickBlocking = this.rightZone?.id === 'block';
    // Holding the center grabs too, and the thumb can then slide straight to a choice
    if (this.rightTapStartMs !== null && now - this.rightTapStartMs >= RIGHT_STICK.grabHoldMs) {
      this.rightTapStartMs = null;
      this.grabQueued = true;
    }

    const moveX = this.computeEffectiveMoveX();
    const kbAimY = this.computeKeyboardAimY();
    const aimY = kbAimY !== 0 ? kbAimY : this.touchAimY;
    const kbCrouch = this.downKeysHeld.size > 0 || this.ctrlKeysHeld.size > 0;
    const rightStickAttack = this.touchSectorQueued ?? this.kbSectorQueued ?? null;

    const state: InputState = {
      moveX,
      aimY,
      jumpJustPressed: this.kbJumpQueued || this.touchJumpQueued,
      crouchHeld: kbCrouch || this.touchCrouchHeld,
      punchJustPressed: this.kbPunchQueued || this.touchPunchQueued,
      kickJustPressed: this.kbKickQueued || this.touchKickQueued,
      dodgeJustPressed: this.kbDodgeQueued || this.touchDodgeQueued,
      specialJustPressed: this.kbSpecialQueued || this.touchSpecialQueued,
      blockHeld: this.keyLHeld || this.padBlockHeld || stickBlocking,
      rightStickAttack,
      downDiagonalJustPressed: this.kbDownDiagQueued || this.touchDownDiagQueued,
      specialHoldProgress,
      grabJustPressed: this.grabQueued,
    };

    this.clearQueuedEdgeTriggers();
    return state;
  }

  /** Opens the menu before the first fight. */
  public showWelcomeMenu(): void {
    this.menu.open(true);
  }

  public showMenu(): void {
    this.menu.open();
  }

  /** Forgets everything held or pressed, for when a page opens over the fight. */
  public releaseControls(): void {
    this.resetAllInputs();
  }

  /** Opens the page where points are spent. */
  public showPoints(prompt: SkillPointsPrompt): void {
    this.menu.close();
    this.skillPoints.open(prompt);
    this.resetAllInputs();
  }

  /** Shows the parts of the page that belong to a play mode. */
  public setMode(mode: GameMode, isFistsOnly = false): void {
    this.menu.setMode(mode);
    this.dom.rightCombatStick?.classList.toggle('is-boxing', isFistsOnly);
    if (this.dom.waveCounter) {
      this.dom.waveCounter.hidden = mode !== 'horde';
    }
  }

  /** Shows how the computer opponent acts, in modes where that can be chosen. */
  public setSparringMode(mode: SparringMode): void {
    this.menu.setSparringMode(mode);
  }

  public setWave(wave: number, enemiesLeft: number): void {
    const waveText = `Wave ${wave}`;
    const leftText = `${enemiesLeft} left`;
    if (waveText !== this.cache.waveText && this.dom.waveNumber) {
      this.cache.waveText = waveText;
      this.dom.waveNumber.textContent = waveText;
    }
    if (leftText !== this.cache.waveLeftText && this.dom.waveLeft) {
      this.cache.waveLeftText = leftText;
      this.dom.waveLeft.textContent = leftText;
    }
  }

  /** Opens the end-of-run page, with buttons to try again or go back to Arena. */
  public showHordeResult({ wave, wavesCleared, knockouts }: HordeResult): void {
    this.menu.close();
    this.hordeModalOpen = true;
    const { hordeResultTitle, hordeWavesCleared, hordeKnockouts, hordeTally, hordeModal } = this.dom;
    if (hordeResultTitle) {
      hordeResultTitle.textContent = `YOU FELL ON WAVE ${wave}`;
    }
    if (hordeWavesCleared) {
      hordeWavesCleared.textContent = String(wavesCleared);
    }
    if (hordeKnockouts) {
      hordeKnockouts.textContent = String(knockouts);
    }
    if (hordeTally) {
      const { path, width, height } = tallyMarks(knockouts);
      hordeTally.setAttribute('d', path);
      const svg = hordeTally.ownerSVGElement;
      svg?.setAttribute('viewBox', `0 0 ${width} ${height}`);
      svg?.setAttribute('width', String(width));
      svg?.setAttribute('height', String(height));
      svg?.toggleAttribute('hidden', knockouts === 0);
    }
    if (hordeModal) {
      hordeModal.hidden = false;
    }
  }

  private hideHordeResult(): void {
    this.hordeModalOpen = false;
    if (this.dom.hordeModal) {
      this.dom.hordeModal.hidden = true;
    }
    this.resetAllInputs();
  }

  /** Puts the page in the state that a new render cache assumes. */
  private resetHudDom(): void {
    const { dom } = this;
    for (const gauge of [dom.p1CircleHud, dom.p2CircleHud]) {
      gauge?.classList.remove('is-low-hp', 'is-special-ready');
    }
    for (const element of [dom.p2CircleHud, dom.p2Tag]) {
      if (element) {
        element.style.visibility = '';
      }
    }
    dom.rightCombatStick?.classList.remove('is-special-ready', 'is-grapple-ready');
    dom.rightSpecialHoldArc?.classList.remove('is-ready');
    dom.roundBanner?.classList.remove('is-visible');
    for (const element of [
      dom.p1SpecialsStars,
      dom.p2SpecialsStars,
      dom.p1Combo,
      dom.p2Combo,
    ]) {
      if (element) {
        element.hidden = true;
      }
    }
    dom.p1StatusRow?.replaceChildren();
    dom.p2StatusRow?.replaceChildren();
  }

  /**
   * Displays a non-blocking sketched notebook toast banner near the top-center for ~2.4s.
   */
  public showToast(text: string): void {
    if (this.toastTimerId !== null) {
      window.clearTimeout(this.toastTimerId);
      this.toastTimerId = null;
    }

    if (this.dom.notebookToastText) {
      this.dom.notebookToastText.textContent = text;
    } else if (this.dom.notebookToast) {
      this.dom.notebookToast.textContent = text;
    }

    this.dom.notebookToast?.classList.add('is-visible');

    this.toastTimerId = window.setTimeout(() => {
      this.dom.notebookToast?.classList.remove('is-visible');
      this.toastTimerId = null;
    }, TOAST_DURATION_MS);
  }

  /**
   * Diffs and updates top-left & top-right 54x54 circular SVG gauges, micro-pills,
   * right-stick Special-ready pulse, menu readouts, and transient round banners.
   */
  /** Lights up the center of the right stick when the opponent is close enough to grab. */
  public setGrappleReady(ready: boolean): void {
    this.dom.rightCombatStick?.classList.toggle('is-grapple-ready', ready);
  }

  /** Tells the sticks whether the player is holding an opponent and choosing what to do. */
  public setHolding(isHolding: boolean): void {
    if (isHolding === this.isHolding) {
      return;
    }
    this.isHolding = isHolding;
    if (this.isPadOnRight) {
      // A direction already held when the grab lands counts as the choice
      this.isPadPushSpent = !isHolding;
      this.rightStickArmedFromInner = isHolding;
      this.rightStickLastFiredSector = null;
      this.setRightZone(null, performance.now());
    }
  }

  private showPlace(boxes: readonly PlaceBox[]): void {
    const text = boxes.map(({ label, value }) => (value === undefined ? label : `${label} ${value}`)).join(', ');
    const { fightPlace } = this.dom;
    if (text === this.cache.placeText || !fightPlace) {
      return;
    }
    this.cache.placeText = text;
    fightPlace.hidden = boxes.length === 0;
    fightPlace.replaceChildren(
      ...boxes.map(({ label, value }) =>
        make('span', 'fight-place__box', [
          make('span', '', label),
          ...(value === undefined ? [] : [make('strong', '', String(value))]),
        ]),
      ),
    );
  }

  public updateHud(snapshot: HudSnapshot): void {
    for (const key of ['p1Style', 'p1Rank', 'p2Style', 'p2Rank'] as const) {
      if (snapshot[key] !== this.cache[key]) {
        this.cache[key] = snapshot[key];
        this.dom[key]?.replaceChildren(snapshot[key]);
      }
    }

    // Player 1 Circular Gauge: Outer HP Ring (r=22) + Center Remaining HP Numeral
    const p1ClampedHp = Math.max(0, Math.ceil(snapshot.p1Hp));
    const p1Max = Math.max(1, Math.round(snapshot.p1MaxHp));
    const p1HpNumStr = String(p1ClampedHp);
    if (p1HpNumStr !== this.cache.p1HpText) {
      this.cache.p1HpText = p1HpNumStr;
      if (this.dom.p1HpText) {
        this.dom.p1HpText.textContent = p1HpNumStr;
      }
    }

    const p1HpPct = Math.max(0, Math.min(100, (snapshot.p1Hp / p1Max) * 100));
    const p1HpOffset = (HP_RING_CIRCUMFERENCE * (1 - p1HpPct / 100)).toFixed(2);
    if (p1HpOffset !== this.cache.p1HpOffset) {
      this.cache.p1HpOffset = p1HpOffset;
      if (this.dom.p1HpRing) {
        this.dom.p1HpRing.style.strokeDashoffset = p1HpOffset;
      }
    }

    const p1LowHp = p1HpPct > 0 && p1HpPct <= 25;
    if (p1LowHp !== this.cache.p1LowHp) {
      this.cache.p1LowHp = p1LowHp;
      this.dom.p1CircleHud?.classList.toggle('is-low-hp', p1LowHp);
    }

    // Player 1 Circular Gauge: Middle CP / Special Ring (r=16.5) & Stored ★ Badge
    const p1CpPct = Math.max(0, Math.min(100, (snapshot.p1CombatPoints / SPECIAL_COST) * 100));
    const p1EffectiveCpPct = snapshot.p1SpecialReady && p1CpPct < 10 ? 100 : p1CpPct;
    const p1CpOffset = (CP_RING_CIRCUMFERENCE * (1 - p1EffectiveCpPct / 100)).toFixed(2);
    if (p1CpOffset !== this.cache.p1CpOffset) {
      this.cache.p1CpOffset = p1CpOffset;
      if (this.dom.p1CpRing) {
        this.dom.p1CpRing.style.strokeDashoffset = p1CpOffset;
      }
    }

    if (snapshot.p1SpecialReady !== this.cache.p1SpecialReady) {
      this.cache.p1SpecialReady = snapshot.p1SpecialReady;
      this.dom.p1CircleHud?.classList.toggle('is-special-ready', snapshot.p1SpecialReady);
      this.dom.rightCombatStick?.classList.toggle('is-special-ready', snapshot.p1SpecialReady);
      this.dom.rightSpecialHoldArc?.classList.toggle('is-ready', snapshot.p1SpecialReady);
      if (!this.rightInSpecialWedge) {
        this.syncRightSpecialArcDom(0);
      }
    }

    const p1StarsCount = Math.max(0, Math.floor(snapshot.p1StoredSpecials));
    const p1HasSpecials = p1StarsCount > 0;
    const p1SpecialsText = p1StarsCount > 1 ? String(p1StarsCount) : '';
    if (p1SpecialsText !== this.cache.p1SpecialsText) {
      this.cache.p1SpecialsText = p1SpecialsText;
      if (this.dom.p1SpecialsStars) {
        this.dom.p1SpecialsStars.textContent = p1SpecialsText;
      }
    }
    if (p1HasSpecials !== this.cache.p1HasSpecials) {
      this.cache.p1HasSpecials = p1HasSpecials;
      if (this.dom.p1SpecialsStars) {
        this.dom.p1SpecialsStars.hidden = !p1HasSpecials;
      }
    }

    // Player 1 Active Micro-Pills (Combo & Hobbles only when active)
    const p1ComboVisible = snapshot.p1Combo >= 2;
    if (p1ComboVisible) {
      const p1ComboText = `${snapshot.p1Combo}x`;
      if (p1ComboText !== this.cache.p1ComboText) {
        this.cache.p1ComboText = p1ComboText;
        if (this.dom.p1Combo) {
          this.dom.p1Combo.textContent = p1ComboText;
        }
      }
    }
    if (p1ComboVisible !== this.cache.p1ComboVisible) {
      this.cache.p1ComboVisible = p1ComboVisible;
      if (this.dom.p1Combo) {
        this.dom.p1Combo.hidden = !p1ComboVisible;
      }
    }

    const p1Statuses = this.collectStatusBadges(snapshot.p1Hobbles, snapshot.p1SpeedBoostMs);
    const p1StatusKey = p1Statuses.join('|');
    if (p1StatusKey !== this.cache.p1StatusKey) {
      this.cache.p1StatusKey = p1StatusKey;
      this.renderStatusRow(this.dom.p1StatusRow, p1Statuses);
    }

    // Player 2 Circular Gauge
    if (snapshot.p2Visible !== this.cache.p2Visible) {
      this.cache.p2Visible = snapshot.p2Visible;
      if (this.dom.p2CircleHud) {
        this.dom.p2CircleHud.style.visibility = snapshot.p2Visible ? '' : 'hidden';
      }
      if (this.dom.p2Tag) {
        this.dom.p2Tag.style.visibility = snapshot.p2Visible ? '' : 'hidden';
      }
    }

    const p2ClampedHp = Math.max(0, Math.ceil(snapshot.p2Hp));
    const p2Max = Math.max(1, Math.round(snapshot.p2MaxHp));
    const p2HpNumStr = String(p2ClampedHp);
    if (p2HpNumStr !== this.cache.p2HpText) {
      this.cache.p2HpText = p2HpNumStr;
      if (this.dom.p2HpText) {
        this.dom.p2HpText.textContent = p2HpNumStr;
      }
    }

    const p2HpPct = Math.max(0, Math.min(100, (snapshot.p2Hp / p2Max) * 100));
    const p2HpOffset = (HP_RING_CIRCUMFERENCE * (1 - p2HpPct / 100)).toFixed(2);
    if (p2HpOffset !== this.cache.p2HpOffset) {
      this.cache.p2HpOffset = p2HpOffset;
      if (this.dom.p2HpRing) {
        this.dom.p2HpRing.style.strokeDashoffset = p2HpOffset;
      }
    }

    const p2LowHp = p2HpPct > 0 && p2HpPct <= 25;
    if (p2LowHp !== this.cache.p2LowHp) {
      this.cache.p2LowHp = p2LowHp;
      this.dom.p2CircleHud?.classList.toggle('is-low-hp', p2LowHp);
    }

    const p2StarsCount = Math.max(0, Math.floor(snapshot.p2StoredSpecials));
    const p2SpecialReady = snapshot.p2CombatPoints >= SPECIAL_COST || p2StarsCount > 0;
    const p2CpPct = Math.max(0, Math.min(100, (snapshot.p2CombatPoints / SPECIAL_COST) * 100));
    const p2EffectiveCpPct = p2SpecialReady && p2CpPct < 10 ? 100 : p2CpPct;
    const p2CpOffset = (CP_RING_CIRCUMFERENCE * (1 - p2EffectiveCpPct / 100)).toFixed(2);
    if (p2CpOffset !== this.cache.p2CpOffset) {
      this.cache.p2CpOffset = p2CpOffset;
      if (this.dom.p2CpRing) {
        this.dom.p2CpRing.style.strokeDashoffset = p2CpOffset;
      }
    }

    if (p2SpecialReady !== this.cache.p2SpecialReady) {
      this.cache.p2SpecialReady = p2SpecialReady;
      this.dom.p2CircleHud?.classList.toggle('is-special-ready', p2SpecialReady);
    }

    const p2HasSpecials = p2StarsCount > 0;
    const p2SpecialsText = p2StarsCount > 1 ? String(p2StarsCount) : '';
    if (p2SpecialsText !== this.cache.p2SpecialsText) {
      this.cache.p2SpecialsText = p2SpecialsText;
      if (this.dom.p2SpecialsStars) {
        this.dom.p2SpecialsStars.textContent = p2SpecialsText;
      }
    }
    if (p2HasSpecials !== this.cache.p2HasSpecials) {
      this.cache.p2HasSpecials = p2HasSpecials;
      if (this.dom.p2SpecialsStars) {
        this.dom.p2SpecialsStars.hidden = !p2HasSpecials;
      }
    }

    const p2ComboVisible = snapshot.p2Combo >= 2;
    if (p2ComboVisible) {
      const p2ComboText = `${snapshot.p2Combo}x`;
      if (p2ComboText !== this.cache.p2ComboText) {
        this.cache.p2ComboText = p2ComboText;
        if (this.dom.p2Combo) {
          this.dom.p2Combo.textContent = p2ComboText;
        }
      }
    }
    if (p2ComboVisible !== this.cache.p2ComboVisible) {
      this.cache.p2ComboVisible = p2ComboVisible;
      if (this.dom.p2Combo) {
        this.dom.p2Combo.hidden = !p2ComboVisible;
      }
    }

    const p2Statuses = this.collectStatusBadges(snapshot.p2Hobbles, 0);
    const p2StatusKey = p2Statuses.join('|');
    if (p2StatusKey !== this.cache.p2StatusKey) {
      this.cache.p2StatusKey = p2StatusKey;
      this.renderStatusRow(this.dom.p2StatusRow, p2Statuses);
    }

    // Match status in the menu & center Transient Round Banner
    this.showPlace(snapshot.place);
    if (snapshot.roundText !== this.cache.roundText) {
      this.cache.roundText = snapshot.roundText;
      this.menu.setStatus(snapshot.roundText);
    }

    const trimmedBanner = snapshot.bannerText.trim();
    const bannerVisible = trimmedBanner.length > 0;
    if (trimmedBanner !== this.cache.bannerText) {
      this.cache.bannerText = trimmedBanner;
      if (this.dom.roundBannerText) {
        this.dom.roundBannerText.textContent = trimmedBanner;
      } else if (this.dom.roundBanner) {
        this.dom.roundBanner.textContent = trimmedBanner;
      }
    }
    if (bannerVisible !== this.cache.bannerVisible) {
      this.cache.bannerVisible = bannerVisible;
      this.dom.roundBanner?.classList.toggle('is-visible', bannerVisible);
    }
  }

  /**
   * Detaches all window and DOM event listeners cleanly.
   */
  public destroy(): void {
    if (this.destroyed) {
      return;
    }
    this.destroyed = true;
    this.menu.destroy();
    this.skillPoints.destroy();

    if (this.toastTimerId !== null) {
      window.clearTimeout(this.toastTimerId);
      this.toastTimerId = null;
    }

    this.scene.events.off('shutdown', this.onSceneDestroyBound);
    this.scene.events.off('destroy', this.onSceneDestroyBound);

    window.removeEventListener('keydown', this.onKeyDownBound);
    window.removeEventListener('keyup', this.onKeyUpBound);
    window.removeEventListener('blur', this.onWindowBlurBound);
    window.removeEventListener('pointermove', this.onWindowPointerMoveBound);
    window.removeEventListener('pointerup', this.onWindowPointerUpBound);
    window.removeEventListener('pointercancel', this.onWindowPointerCancelBound);

    this.dom.touchControls?.removeEventListener('contextmenu', this.onContextMenuBound);
    this.dom.leftTouchZone?.removeEventListener('pointerdown', this.onLeftPadPointerDownBound);
    this.dom.rightTouchZone?.removeEventListener(
      'pointerdown',
      this.onRightStickPointerDownBound,
    );


    this.dom.btnBottomMenu?.removeEventListener('click', this.onMenuBtnClickBound);

    this.dom.btnHordeRetry?.removeEventListener('click', this.onHordeRetryClickBound);
    this.dom.btnHordeLeave?.removeEventListener('click', this.onHordeLeaveClickBound);

    this.resetAllInputs();
  }

  private attachListeners(): void {
    this.scene.events.once('shutdown', this.onSceneDestroyBound);
    this.scene.events.once('destroy', this.onSceneDestroyBound);

    window.addEventListener('keydown', this.onKeyDownBound);
    window.addEventListener('keyup', this.onKeyUpBound);
    window.addEventListener('blur', this.onWindowBlurBound);
    window.addEventListener('pointermove', this.onWindowPointerMoveBound, { passive: false });
    window.addEventListener('pointerup', this.onWindowPointerUpBound);
    window.addEventListener('pointercancel', this.onWindowPointerCancelBound);

    this.dom.touchControls?.addEventListener('contextmenu', this.onContextMenuBound);
    this.dom.leftTouchZone?.addEventListener('pointerdown', this.onLeftPadPointerDownBound, {
      passive: false,
    });
    this.dom.rightTouchZone?.addEventListener('pointerdown', this.onRightStickPointerDownBound, {
      passive: false,
    });


    this.dom.btnBottomMenu?.addEventListener('click', this.onMenuBtnClickBound);

    this.dom.btnHordeRetry?.addEventListener('click', this.onHordeRetryClickBound);
    this.dom.btnHordeLeave?.addEventListener('click', this.onHordeLeaveClickBound);
  }

  private collectStatusBadges(hobbles: ReadonlyArray<string>, speedBoostMs: number): string[] {
    const out: string[] = [];
    let hasSpeed = false;

    for (const raw of hobbles) {
      const clean = normalizeStatusBadgeLabel(raw);
      if (!clean) {
        continue;
      }
      if (clean.startsWith('SPEED')) {
        hasSpeed = true;
      }
      if (!out.includes(clean)) {
        out.push(clean);
      }
    }

    if (speedBoostMs > 0 && !hasSpeed) {
      out.push('SPEED+');
    }

    return out;
  }

  private renderStatusRow(container: HTMLElement | null, badges: ReadonlyArray<string>): void {
    if (!container) {
      return;
    }
    container.textContent = '';
    for (const badge of badges) {
      const chip = document.createElement('span');
      if (badge.startsWith('SPEED')) {
        chip.className = 'status-badge status-badge--buff';
      } else if (badge.includes('STUN')) {
        chip.className = 'status-badge status-badge--stun';
      } else {
        chip.className = 'status-badge';
      }
      chip.textContent = badge;
      container.appendChild(chip);
    }
  }

  // =========================================================================
  // KEYBOARD HANDLERS WITH FULL RIGHT-STICK SECTOR & DOWN-DIAGONAL PARITY
  // =========================================================================

  private handleKeyDown(e: KeyboardEvent): void {
    if (isEditableElement(e.target)) {
      return;
    }

    const code = resolveKeyCode(e);

    if (this.isModalOpen()) {
      if (code === 'Escape') {
        e.preventDefault();
        this.menu.close();
      }
      return;
    }

    if (PREVENT_DEFAULT_CODES.has(code)) {
      e.preventDefault();
    }

    switch (code) {
      case 'KeyA':
      case 'ArrowLeft':
        this.leftKeysHeld.add(code);
        this.lastHorizontalDir = -1;
        if (!e.repeat) {
          this.syncKeyboardDownDiagonalEdge();
        }
        break;

      case 'KeyD':
      case 'ArrowRight':
        this.rightKeysHeld.add(code);
        this.lastHorizontalDir = 1;
        if (!e.repeat) {
          this.syncKeyboardDownDiagonalEdge();
        }
        break;

      case 'KeyW':
      case 'ArrowUp':
        this.upKeysHeld.add(code);
        break;

      case 'KeyS':
      case 'ArrowDown':
        this.downKeysHeld.add(code);
        if (!e.repeat) {
          this.syncKeyboardDownDiagonalEdge();
        }
        break;

      case 'ControlLeft':
      case 'ControlRight':
        this.ctrlKeysHeld.add(code);
        if (!e.repeat) {
          this.syncKeyboardDownDiagonalEdge();
        }
        break;

      case 'Space':
        if (!e.repeat) {
          this.kbJumpQueued = true;
        }
        break;

      case 'KeyJ':
        if (!e.repeat) {
          this.kbPunchQueued = true;
          if (this.upKeysHeld.size > 0) {
            this.kbSectorQueued = 'uppercut';
          } else if (this.ctrlKeysHeld.size > 0) {
            this.kbSectorQueued = 'low_punch';
          } else if (this.downKeysHeld.size > 0) {
            this.kbSectorQueued = 'body_shot';
          } else {
            this.kbSectorQueued = 'straight_punch';
          }
        }
        break;

      case 'KeyU':
        if (!e.repeat) {
          this.kbPunchQueued = true;
          this.kbSectorQueued = 'hook';
        }
        break;

      case 'KeyY':
        if (!e.repeat) {
          this.kbPunchQueued = true;
          this.kbSectorQueued = 'elbow';
        }
        break;

      case 'KeyK':
        if (!e.repeat) {
          this.kbKickQueued = true;
          if (this.upKeysHeld.size > 0) {
            this.kbSectorQueued = 'high_kick';
          } else if (this.downKeysHeld.size > 0 || this.ctrlKeysHeld.size > 0) {
            this.kbSectorQueued = 'low_sweep';
          } else {
            this.kbSectorQueued = 'straight_kick';
          }
        }
        break;

      case 'KeyO':
        if (!e.repeat) {
          this.kbKickQueued = true;
          this.kbSectorQueued = 'higher_kick';
        }
        break;

      case 'KeyM':
        if (!e.repeat) {
          this.kbKickQueued = true;
          this.kbSectorQueued = 'leg_kick';
        }
        break;

      case 'KeyN':
        if (!e.repeat) {
          this.kbKickQueued = true;
          this.kbSectorQueued = 'stomp';
        }
        break;

      case 'KeyG':
        if (!e.repeat) {
          this.grabQueued = true;
        }
        break;

      case 'KeyI':
        if (!e.repeat) {
          this.kbSpecialQueued = true;
        }
        break;

      case 'KeyL':
        if (!e.repeat && !this.keyLHeld) {
          this.keyLHeld = true;
          this.keyLDownAt = performance.now();
          if (this.computeEffectiveMoveX() !== 0) {
            this.kbDodgeQueued = true;
            this.keyLDodgedOnPress = true;
          } else {
            this.keyLDodgedOnPress = false;
          }
        }
        break;

      default:
        break;
    }
  }

  private handleKeyUp(e: KeyboardEvent): void {
    const code = resolveKeyCode(e);
    if (this.isModalOpen()) {
      return;
    }
    if (!isEditableElement(e.target) && PREVENT_DEFAULT_CODES.has(code)) {
      e.preventDefault();
    }

    switch (code) {
      case 'KeyA':
      case 'ArrowLeft':
        this.leftKeysHeld.delete(code);
        this.syncKeyboardDownDiagonalEdge();
        break;

      case 'KeyD':
      case 'ArrowRight':
        this.rightKeysHeld.delete(code);
        this.syncKeyboardDownDiagonalEdge();
        break;

      case 'KeyW':
      case 'ArrowUp':
        this.upKeysHeld.delete(code);
        break;

      case 'KeyS':
      case 'ArrowDown':
        this.downKeysHeld.delete(code);
        this.syncKeyboardDownDiagonalEdge();
        break;

      case 'ControlLeft':
      case 'ControlRight':
        this.ctrlKeysHeld.delete(code);
        this.syncKeyboardDownDiagonalEdge();
        break;

      case 'KeyL':
        if (this.keyLHeld) {
          const heldDuration = performance.now() - this.keyLDownAt;
          if (!this.keyLDodgedOnPress && heldDuration <= QUICK_DODGE_TAP_MS) {
            this.kbDodgeQueued = true;
          }
        }
        this.keyLHeld = false;
        this.keyLDodgedOnPress = false;
        break;

      default:
        break;
    }
  }

  private syncKeyboardDownDiagonalEdge(): void {
    const downHeld = this.downKeysHeld.size > 0 || this.ctrlKeysHeld.size > 0;
    const horiz = this.computeKeyboardMoveX();
    const sign: -1 | 0 | 1 = horiz > 0 ? 1 : horiz < 0 ? -1 : 0;

    if (!downHeld || sign === 0) {
      this.kbDownDiagLatchedSign = 0;
      return;
    }

    if (this.kbDownDiagLatchedSign !== sign) {
      this.kbDownDiagQueued = true;
      this.kbDownDiagLatchedSign = sign;
    }
  }

  private computeKeyboardMoveX(): number {
    const left = this.leftKeysHeld.size > 0;
    const right = this.rightKeysHeld.size > 0;
    if (left && right) {
      return this.lastHorizontalDir;
    }
    if (left) {
      return -1;
    }
    if (right) {
      return 1;
    }
    return 0;
  }

  private computeKeyboardAimY(): number {
    const up = this.upKeysHeld.size > 0;
    const down = this.downKeysHeld.size > 0;
    const ctrl = this.ctrlKeysHeld.size > 0;

    if (up && down) {
      return 0;
    }
    if (up) {
      return -1;
    }
    if (down || ctrl) {
      return 1;
    }
    return 0;
  }

  private computeEffectiveMoveX(): number {
    const kbMoveX = this.computeKeyboardMoveX();
    if (kbMoveX !== 0) {
      return kbMoveX;
    }
    return Math.max(-1, Math.min(1, this.touchMoveX));
  }

  // =========================================================================
  // PLUGGED-IN CONTROLLER: PUSHES THE SAME TWO STICKS AS A THUMB ON THE SCREEN
  // =========================================================================

  private updateGamepad(): void {
    // Two windows side by side must not both answer to one controller
    if (!document.hasFocus()) {
      this.padBlockHeld = false;
      this.releaseGamepadSticks();
      return;
    }

    const frame = gamepadReader.read();
    const notice = gamepadReader.takeNotice();
    if (notice !== null) {
      this.showToast(notice);
      this.menu.setGamepadButtons(gamepadReader.buttonNames);
    }

    this.padBlockHeld = false;
    const wasModalOpen = this.isModalOpen();
    this.gamepadMenu.update(frame);
    if (!frame || wasModalOpen) {
      this.releaseGamepadSticks();
      return;
    }
    if (frame.pressed.has('start')) {
      this.menu.open();
      return;
    }
    this.pushGamepadSticks(frame);
    this.pressGamepadButtons(frame);
  }

  private pushGamepadSticks({ left, right }: PadFrame): void {
    if (this.leftPadPointerId === null) {
      if (left.x !== 0 || left.y !== 0) {
        this.isPadOnLeft = true;
        this.dom.leftThumbPad?.classList.add('is-active');
        this.leftStickOrigin ??= this.dom.leftThumbPad && this.measureStick(this.dom.leftThumbPad);
        this.applyLeftStick(left.x, left.y, GAMEPAD.leftStick);
      } else if (this.isPadOnLeft) {
        this.resetLeftPad();
      }
    }
    if (this.rightStickPointerId === null) {
      if (right.x !== 0 || right.y !== 0) {
        this.isPadOnRight = true;
        this.dom.rightCombatStick?.classList.add('is-active');
        this.rightStickOrigin ??=
          this.dom.rightCombatStick && this.measureStick(this.dom.rightCombatStick);
        if (this.isPadPushSpent && Math.hypot(right.x, right.y) < GAMEPAD.rightStick.centerMax) {
          this.isPadPushSpent = false;
        }
        if (this.isHolding) {
          this.padPush.reset();
          if (!this.isPadPushSpent) {
            this.applyRightStick(right.x, right.y, GAMEPAD.holdStick, HOLD_STICK_ZONES);
          }
        } else {
          this.pushRightStick(right);
        }
      } else if (this.isPadOnRight) {
        this.resetRightStick();
      }
    }
  }

  private pushRightStick(right: StickPosition): void {
    const isHeld = this.rightZone?.id === 'block' || this.rightZone?.id === 'special';
    const { at, isNew } = this.padPush.update(right, performance.now(), isHeld);
    if (this.isPadPushSpent) {
      return;
    }
    if (at === null || isNew) {
      this.rearmRightStick();
    }
    if (at !== null) {
      this.applyRightStick(at.x, at.y, GAMEPAD.rightStick);
    } else {
      this.moveRightNub(right.x, right.y);
    }
  }

  private pressGamepadButtons({ left, held, pressed }: PadFrame): void {
    const layout = this.profile.padLayout;
    const does = (buttons: ReadonlySet<PadButton>, action: PadAction): boolean =>
      MAPPED_BUTTONS.some((button) => layout[button] === action && buttons.has(button));

    this.padBlockHeld = does(held, 'block');
    this.touchJumpQueued ||= does(pressed, 'jump');
    this.touchDodgeQueued ||= does(pressed, 'dodge');
    this.touchSpecialQueued ||= does(pressed, 'combo');
    this.grabQueued ||= does(pressed, 'grab');
    // The left stick aims these two, as W and S do for J and K
    const aimY = Math.abs(left.y) < GAMEPAD.buttonAim ? 0 : left.y;
    if (does(pressed, 'hit')) {
      this.touchPunchQueued = true;
      this.touchSectorQueued = aimY < 0 ? 'uppercut' : aimY > 0 ? 'body_shot' : 'straight_punch';
    } else if (does(pressed, 'kick')) {
      this.touchKickQueued = true;
      this.touchSectorQueued = aimY < 0 ? 'high_kick' : aimY > 0 ? 'low_kick' : 'straight_kick';
    }
  }

  private releaseGamepadSticks(): void {
    if (this.isPadOnLeft) {
      this.resetLeftPad();
    }
    if (this.isPadOnRight) {
      this.resetRightStick();
    }
  }

  // =========================================================================
  // DUAL RADIAL CONTROL STICKS (MULTI-TOUCH ISOLATED BY pointerId)
  // =========================================================================

  /** Sticks never move: the thumb is always measured from the drawn center. */
  private measureStick(stick: HTMLElement): StickOrigin {
    const rect = stick.getBoundingClientRect();
    return {
      x: rect.left + rect.width * 0.5,
      y: rect.top + rect.height * 0.5,
      radius: Math.max(1, rect.width * 0.5),
    };
  }

  private handleLeftPadPointerDown(e: PointerEvent): void {
    if (this.isModalOpen() || this.leftPadPointerId !== null) {
      return;
    }
    e.preventDefault();
    this.resetLeftPad();
    this.leftPadPointerId = e.pointerId;

    if (this.dom.leftThumbPad) {
      try {
        this.dom.leftTouchZone?.setPointerCapture(e.pointerId);
      } catch {
        // Synthetic test PointerEvents may not correspond to an active hardware pointer
      }
      this.dom.leftThumbPad.classList.add('is-active');
      this.leftStickOrigin = this.measureStick(this.dom.leftThumbPad);
    }

    this.updateLeftPadVector(e.clientX, e.clientY);
  }

  private handleRightStickPointerDown(e: PointerEvent): void {
    if (this.isModalOpen() || this.rightStickPointerId !== null) {
      return;
    }
    e.preventDefault();
    this.resetRightStick();
    this.rightStickPointerId = e.pointerId;

    if (this.dom.rightCombatStick) {
      try {
        this.dom.rightTouchZone?.setPointerCapture(e.pointerId);
      } catch {
        // Synthetic test PointerEvents may not correspond to an active hardware pointer
      }
      this.dom.rightCombatStick.classList.add('is-active');
      this.rightStickOrigin = this.measureStick(this.dom.rightCombatStick);
    }

    this.rightTapStartMs = performance.now();
    this.updateRightStickVector(e.clientX, e.clientY);
  }

  private handleWindowPointerMove(e: PointerEvent): void {
    if (this.leftPadPointerId !== null && e.pointerId === this.leftPadPointerId) {
      e.preventDefault();
      this.updateLeftPadVector(e.clientX, e.clientY);
    }
    if (this.rightStickPointerId !== null && e.pointerId === this.rightStickPointerId) {
      e.preventDefault();
      this.updateRightStickVector(e.clientX, e.clientY);
    }
  }

  private handleWindowPointerUp(e: PointerEvent): void {
    if (this.leftPadPointerId !== null && e.pointerId === this.leftPadPointerId) {
      this.resetLeftPad();
    }
    if (this.rightStickPointerId !== null && e.pointerId === this.rightStickPointerId) {
      if (this.rightTapStartMs !== null) {
        this.grabQueued = true;
      }
      this.resetRightStick();
    }
  }

  private handleWindowPointerCancel(e: PointerEvent): void {
    if (this.leftPadPointerId !== null && e.pointerId === this.leftPadPointerId) {
      this.resetLeftPad();
    }
    if (this.rightStickPointerId !== null && e.pointerId === this.rightStickPointerId) {
      this.resetRightStick();
    }
  }

  private updateLeftPadVector(clientX: number, clientY: number): void {
    const origin = this.leftStickOrigin;
    if (origin) {
      this.applyLeftStick((clientX - origin.x) / origin.radius, (clientY - origin.y) / origin.radius);
    }
  }

  /** Moves the left stick to a point, as fractions of its radius from the center. */
  private applyLeftStick(rawLx: number, rawLy: number, feel: LeftStickFeel = LEFT_STICK): void {
    const pad = this.dom.leftThumbPad;
    const origin = this.leftStickOrigin;
    if (!pad || !origin) {
      return;
    }

    const rawDist = Math.hypot(rawLx, rawLy);
    const clampScale = rawDist > 1 ? 1 / rawDist : 1;

    const lx = rawLx * clampScale;
    const ly = rawLy * clampScale;

    const maxNubRadius = Math.max(18, origin.radius - 22);
    const nubX = lx * maxNubRadius;
    const nubY = ly * maxNubRadius;

    if (this.dom.leftThumbNub) {
      this.dom.leftThumbNub.style.transform = `translate3d(${nubX.toFixed(1)}px, ${nubY.toFixed(1)}px, 0)`;
    }

    this.touchMoveX = Math.abs(lx) > feel.deadzoneX ? Number(lx.toFixed(3)) : 0;

    // Upward Jump / Leap Forward / Backflip
    if (ly < feel.jumpThreshold) {
      if (!this.touchUpFlickLatched) {
        this.touchJumpQueued = true;
        this.touchUpFlickLatched = true;
      }
    } else if (ly > feel.jumpRearm) {
      this.touchUpFlickLatched = false;
    }

    // Vertical Aim & Downward Crouch
    if (ly > feel.crouchThreshold) {
      this.touchCrouchHeld = true;
      this.touchAimY = 1;
    } else if (ly < feel.aimUpThreshold) {
      this.touchCrouchHeld = false;
      this.touchAimY = -1;
    } else {
      this.touchCrouchHeld = false;
      this.touchAimY = 0;
    }

    // Down-Diagonal Roll (Down+Back) / Low Slide Attack (Down+Forward)
    const signX: -1 | 0 | 1 = lx > 0 ? 1 : lx < 0 ? -1 : 0;
    if (
      this.touchDownDiagLatchedSign !== 0 &&
      (ly < feel.diagRearmY ||
        (signX !== 0 && signX !== this.touchDownDiagLatchedSign))
    ) {
      this.touchDownDiagLatchedSign = 0;
    }

    if (
      ly > feel.diagYThreshold &&
      Math.abs(lx) > feel.diagXThreshold &&
      signX !== 0 &&
      this.touchDownDiagLatchedSign !== signX
    ) {
      this.touchDownDiagQueued = true;
      this.touchDownDiagLatchedSign = signX;
    }

    pad.classList.toggle('is-aim-up', ly < feel.aimUpThreshold);
    pad.classList.toggle('is-aim-down', ly > feel.diagYThreshold);
    pad.classList.toggle('is-move-left', this.touchMoveX < -0.1);
    pad.classList.toggle('is-move-right', this.touchMoveX > 0.1);
  }

  private resetLeftPad(): void {
    this.leftPadPointerId = null;
    this.isPadOnLeft = false;
    this.leftStickOrigin = null;
    this.touchMoveX = 0;
    this.touchAimY = 0;
    this.touchCrouchHeld = false;
    this.touchUpFlickLatched = false;
    this.touchDownDiagLatchedSign = 0;

    if (this.dom.leftThumbNub) {
      this.dom.leftThumbNub.style.transform = 'translate3d(0px, 0px, 0)';
    }
    if (this.dom.leftThumbPad) {
      this.dom.leftThumbPad.classList.remove(
        'is-active',
        'is-aim-up',
        'is-aim-down',
        'is-move-left',
        'is-move-right',
      );
    }
  }

  private updateRightStickVector(clientX: number, clientY: number): void {
    const origin = this.rightStickOrigin;
    if (!origin) {
      return;
    }

    this.applyRightStick(
      (clientX - origin.x) / origin.radius,
      (clientY - origin.y) / origin.radius,
      RIGHT_STICK,
    );
  }

  /** Moves the right stick to a point, as fractions of its radius from the center. */
  private applyRightStick(
    rawRx: number,
    rawRy: number,
    feel: StickFeel,
    zones: ReadonlyArray<StickZone> = RIGHT_STICK_ZONES,
  ): void {
    const origin = this.rightStickOrigin;
    if (!origin) {
      return;
    }

    const dist = Math.hypot(rawRx, rawRy);

    this.moveRightNub(rawRx, rawRy);

    const now = performance.now();

    if (dist < feel.centerMax) {
      this.rearmRightStick();
      return;
    }

    this.rightTapStartMs = null;
    if (dist < (this.rightZone ? feel.zoneExit : feel.zoneMin)) {
      this.setRightZone(null, now);
      return;
    }

    const angleDeg = (Math.atan2(rawRy, rawRx) * 180) / Math.PI;
    this.setRightZone(findStickZone(angleDeg, this.rightZone, feel.edgeStickinessDeg, zones), now);

    const sector = this.rightStickCurrentSector;
    if (sector === null) {
      return;
    }
    if (
      this.rightStickArmedFromInner ||
      (sector !== this.rightStickLastFiredSector &&
        now - this.rightStickLastFireAtMs >= RIGHT_STICK.sweepCadenceMs)
    ) {
      this.fireRightStickSector(sector, now);
    }
  }

  /** Makes the next zone the stick reaches attack, whichever came before. */
  private rearmRightStick(): void {
    this.rightStickArmedFromInner = true;
    this.rightStickLastFiredSector = null;
    this.setRightZone(null, performance.now());
  }

  private moveRightNub(rx: number, ry: number): void {
    if (this.dom.rightStickNub && this.rightStickOrigin) {
      const travel = Math.max(20, this.rightStickOrigin.radius - 20) / Math.max(1, Math.hypot(rx, ry));
      this.dom.rightStickNub.style.transform = `translate3d(${(rx * travel).toFixed(1)}px, ${(ry * travel).toFixed(1)}px, 0)`;
    }
  }

  private setRightZone(zone: StickZone | null, now: number): void {
    if (zone === this.rightZone) {
      return;
    }
    this.rightZone = zone;
    this.rightStickCurrentSector =
      zone === null || zone.id === 'special' || zone.id === 'block' ? null : zone.id;

    if (zone?.id === 'special' || zone?.id === 'block') {
      this.rightStickLastFiredSector = null;
    }

    this.rightInSpecialWedge = zone?.id === 'special';
    this.rightSpecialHoldMs = 0;
    this.rightSpecialFiredThisHold = false;
    this.rightSpecialLastTickMs = now;
    this.syncRightSpecialArcDom(0);
    this.renderRightStickHighlight(zone);
  }

  private fireRightStickSector(sector: RightStickSector, now: number): void {
    this.touchSectorQueued = sector;
    if (isLeftHitSector(sector)) {
      this.touchPunchQueued = true;
    } else {
      this.touchKickQueued = true;
    }
    this.rightStickArmedFromInner = false;
    this.rightStickLastFiredSector = sector;
    this.rightStickLastFireAtMs = now;
  }

  private renderRightStickHighlight(zone: StickZone | null): void {
    const wedgeEl = this.dom.rightStickActiveWedge;
    if (!wedgeEl) {
      return;
    }
    wedgeEl.setAttribute('d', zone ? describeAnnularWedge(34, 93, zone.startDeg, zone.endDeg) : '');
    wedgeEl.setAttribute(
      'class',
      zone ? `right-stick__active-wedge is-${zone.tone}` : 'right-stick__active-wedge',
    );
  }

  private syncRightSpecialArcDom(progress: number): void {
    const arc = this.dom.rightSpecialHoldArc;
    if (!arc) {
      return;
    }
    if (progress > 0) {
      arc.classList.add('is-holding');
      const offset = Math.max(0, Math.min(100, 100 * (1 - progress)));
      arc.style.strokeDashoffset = offset.toFixed(1);
    } else {
      arc.classList.remove('is-holding');
      arc.style.strokeDashoffset = '';
    }
  }

  private resetRightStick(): void {
    this.rightStickPointerId = null;
    this.isPadOnRight = false;
    this.isPadPushSpent = false;
    this.padPush.reset();
    this.rightStickOrigin = null;
    this.rightTapStartMs = null;
    this.rightStickArmedFromInner = true;
    this.rightStickLastFiredSector = null;
    this.setRightZone(null, performance.now());

    if (this.dom.rightStickNub) {
      this.dom.rightStickNub.style.transform = '';
    }
    if (this.dom.rightCombatStick) {
      this.dom.rightCombatStick.classList.remove('is-active');
    }
  }

  private showSticks(isShown: boolean): void {
    this.profile.setShowSticks(isShown);
    this.resetLeftPad();
    this.resetRightStick();
    this.syncTouchVisibilityDom();
  }

  private syncTouchVisibilityDom(): void {
    this.dom.touchControls?.classList.toggle('is-hidden', !this.profile.showSticks);
  }

  private clearQueuedEdgeTriggers(): void {
    this.kbJumpQueued = false;
    this.kbPunchQueued = false;
    this.kbKickQueued = false;
    this.kbDodgeQueued = false;
    this.kbSpecialQueued = false;
    this.kbSectorQueued = null;
    this.kbDownDiagQueued = false;

    this.touchJumpQueued = false;
    this.touchPunchQueued = false;
    this.touchKickQueued = false;
    this.touchDodgeQueued = false;
    this.touchSpecialQueued = false;
    this.grabQueued = false;
    this.touchSectorQueued = null;
    this.touchDownDiagQueued = false;
  }

  private resetAllInputs(): void {
    this.leftKeysHeld.clear();
    this.rightKeysHeld.clear();
    this.upKeysHeld.clear();
    this.downKeysHeld.clear();
    this.ctrlKeysHeld.clear();
    this.keyLHeld = false;
    this.keyLDodgedOnPress = false;
    this.kbDownDiagLatchedSign = 0;

    this.clearQueuedEdgeTriggers();
    this.resetLeftPad();
    this.resetRightStick();
  }
}
