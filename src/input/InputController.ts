import type Phaser from 'phaser';
import type {
  AvatarAppearance,
  CombatPath,
  GameMode,
  HeadAccessory,
  InputState,
  SkillStat,
  SkillStats,
} from '../types';
import {
  AVATAR_SWATCHES,
  COMBAT_PATHS,
  GAME_MODES,
  MAX_STAT,
  SPECIAL_COST,
} from '../data/gameDesign';

export interface HudSnapshot {
  p1Name: string;
  p1Hp: number;
  p1MaxHp: number;
  p1Stamina: number;
  p1Combo: number;
  p1Xp: number;
  p1SkillLevel: number;
  p1CombatPoints: number;
  p1StoredSpecials: number;
  p1SpecialReady: boolean;
  p1SpeedBoostMs: number;
  p1Hobbles: string[];
  p1PathLabel: string;
  p2Name: string;
  p2Hp: number;
  p2MaxHp: number;
  p2Stamina: number;
  p2Combo: number;
  p2CombatPoints: number;
  p2StoredSpecials: number;
  p2Hobbles: string[];
  roundText: string;
  bannerText: string;
  zoom: number;
  distance: number;
  aiModeLabel: string;
}

export interface HudCallbacks {
  onCycleAiMode: () => void;
  onResetMatch: () => void;
  onChangeAppearance?: (patch: Partial<AvatarAppearance>) => void;
  onChangeCombatPath?: (path: CombatPath) => void;
}

export interface SkillAllocationPrompt {
  points: number;
  currentStats: SkillStats;
  unusedCombatPoints: number;
  onConfirm: (added: SkillStats) => void;
}

interface DodgePressRecord {
  downAt: number;
  dodgedOnPress: boolean;
}

interface HudDomRefs {
  p1Name: HTMLElement | null;
  p1SkillLevel: HTMLElement | null;
  p1HpText: HTMLElement | null;
  p1HpTrack: HTMLElement | null;
  p1HpGhost: HTMLElement | null;
  p1HpFill: HTMLElement | null;
  p1StaminaFill: HTMLElement | null;
  p1XpValue: HTMLElement | null;
  p1CpTrack: HTMLElement | null;
  p1CpFill: HTMLElement | null;
  p1CpText: HTMLElement | null;
  p1SpecialsStars: HTMLElement | null;
  p1PathChip: HTMLElement | null;
  p1StatusRow: HTMLElement | null;
  p1Combo: HTMLElement | null;

  p2Name: HTMLElement | null;
  p2HpText: HTMLElement | null;
  p2HpTrack: HTMLElement | null;
  p2HpGhost: HTMLElement | null;
  p2HpFill: HTMLElement | null;
  p2StaminaFill: HTMLElement | null;
  p2CpTrack: HTMLElement | null;
  p2CpFill: HTMLElement | null;
  p2CpText: HTMLElement | null;
  p2SpecialsStars: HTMLElement | null;
  p2StatusRow: HTMLElement | null;
  p2Combo: HTMLElement | null;

  hudRound: HTMLElement | null;
  hudZoom: HTMLElement | null;
  hudDistance: HTMLElement | null;
  roundBanner: HTMLElement | null;
  roundBannerText: HTMLElement | null;

  notebookToast: HTMLElement | null;
  notebookToastText: HTMLElement | null;

  btnMenu: HTMLButtonElement | null;
  btnAvatar: HTMLButtonElement | null;
  btnAiMode: HTMLButtonElement | null;
  btnRematch: HTMLButtonElement | null;
  btnToggleTouch: HTMLButtonElement | null;

  touchControls: HTMLElement | null;
  leftThumbPad: HTMLElement | null;
  leftThumbNub: HTMLElement | null;
  btnTouchJump: HTMLButtonElement | null;
  btnTouchPunch: HTMLButtonElement | null;
  btnTouchKick: HTMLButtonElement | null;
  btnTouchDodge: HTMLButtonElement | null;
  btnTouchSpecial: HTMLButtonElement | null;

  menuModal: HTMLElement | null;
  btnCloseMenu: HTMLButtonElement | null;
  btnModeArena: HTMLButtonElement | null;
  btnModeJourney: HTMLButtonElement | null;
  btnModeHorde: HTMLButtonElement | null;

  avatarModal: HTMLElement | null;
  btnCloseAvatar: HTMLButtonElement | null;

  skillAllocModal: HTMLElement | null;
  skillPointsRemaining: HTMLElement | null;
  skillUnusedCpNote: HTMLElement | null;
  btnConfirmSkills: HTMLButtonElement | null;
}

interface HudRenderCache {
  p1Name: string;
  p1SkillLevel: string;
  p1HpText: string;
  p1HpWidth: string;
  p1LowHp: boolean;
  p1StaminaWidth: string;
  p1XpValue: string;
  p1CpWidth: string;
  p1CpText: string;
  p1CpReady: boolean;
  p1SpecialsText: string;
  p1HasSpecials: boolean;
  p1SpecialBtnReady: boolean;
  p1PathText: string;
  p1StatusKey: string;
  p1ComboText: string;
  p1ComboVisible: boolean;

  p2Name: string;
  p2HpText: string;
  p2HpWidth: string;
  p2LowHp: boolean;
  p2StaminaWidth: string;
  p2CpWidth: string;
  p2CpText: string;
  p2CpReady: boolean;
  p2SpecialsText: string;
  p2HasSpecials: boolean;
  p2StatusKey: string;
  p2ComboText: string;
  p2ComboVisible: boolean;

  roundText: string;
  zoomText: string;
  distanceText: string;
  bannerText: string;
  bannerVisible: boolean;
  aiModeLabel: string;
}

const QUICK_DODGE_TAP_MS = 180;
const TOAST_DURATION_MS = 2450;
const PAD_DEADZONE_X = 0.18;
const PAD_AIM_UP_THRESHOLD = -0.28;
const PAD_AIM_DOWN_THRESHOLD = 0.3;
const PAD_JUMP_FLICK_THRESHOLD = -0.62;
const PAD_JUMP_FLICK_RELEASE = -0.42;

const SKILL_STAT_KEYS: ReadonlyArray<SkillStat> = [
  'speed',
  'strength',
  'endurance',
  'intuition',
];

const VALID_HEAD_ACCESSORIES = new Set<HeadAccessory>([
  'none',
  'headband',
  'cap',
  'helmet',
]);

const VALID_COMBAT_PATHS = new Set<CombatPath>([
  'unchosen',
  'fighter',
  'soldier',
  'cyber',
  'mystic',
]);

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
  };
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
    case 'k':
    case 'K':
      return 'KeyK';
    case 'l':
    case 'L':
      return 'KeyL';
    case 'i':
    case 'I':
      return 'KeyI';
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

/**
 * Unified 2D street-fighting input controller, notebook DOM HUD bridge,
 * mode/avatar/path lab overlays, and between-round skill allocation drawer.
 */
export class InputController {
  private readonly scene: Phaser.Scene;
  private readonly callbacks: HudCallbacks | undefined;
  private readonly dom: HudDomRefs;
  private readonly cache: HudRenderCache;

  private destroyed = false;
  private touchControlsVisible = true;

  // Modal & toast state
  private menuModalOpen = false;
  private avatarModalOpen = false;
  private skillModalOpen = false;
  private onSelectArenaCallback: ((mode: GameMode) => void) | undefined;
  private activeSkillPrompt: SkillAllocationPrompt | null = null;
  private pendingSkillAdds: SkillStats = {
    speed: 0,
    strength: 0,
    endurance: 0,
    intuition: 0,
  };
  private toastTimerId: number | null = null;

  // Cached profile snapshot for synced UI controls
  private profileAppearance: AvatarAppearance = {
    inkColor: AVATAR_SWATCHES[0]?.inkColor ?? 0x172554,
    accentColor: AVATAR_SWATCHES[0]?.accentColor ?? 0x2563eb,
    headSolid: false,
    headAccessory: 'headband',
    hasArmor: false,
  };
  private profilePath: CombatPath = 'unchosen';
  private profileStats: SkillStats = {
    speed: 0,
    strength: 0,
    endurance: 0,
    intuition: 0,
  };

  // Keyboard continuous state
  private readonly leftKeysHeld = new Set<string>();
  private readonly rightKeysHeld = new Set<string>();
  private readonly upKeysHeld = new Set<string>();
  private readonly downKeysHeld = new Set<string>();
  private readonly ctrlKeysHeld = new Set<string>();
  private lastHorizontalDir: -1 | 1 = 1;

  private spaceHeld = false;
  private keyJHeld = false;
  private keyKHeld = false;
  private keyLHeld = false;
  private keyIHeld = false;
  private keyLDownAt = 0;
  private keyLDodgedOnPress = false;

  // Keyboard one-frame edge triggers
  private kbJumpQueued = false;
  private kbPunchQueued = false;
  private kbKickQueued = false;
  private kbDodgeQueued = false;
  private kbSpecialQueued = false;

  // Mobile Left-Thumb Pad state (isolated by pointerId)
  private leftPadPointerId: number | null = null;
  private touchMoveX = 0;
  private touchAimY = 0;
  private touchCrouchHeld = false;
  private touchUpFlickLatched = false;

  // Mobile Action Buttons state (isolated by pointerId sets/maps)
  private readonly jumpTouchPointers = new Set<number>();
  private readonly punchTouchPointers = new Set<number>();
  private readonly kickTouchPointers = new Set<number>();
  private readonly specialTouchPointers = new Set<number>();
  private readonly dodgeTouchPointers = new Map<number, DodgePressRecord>();

  private lastPointerStamp = 0;

  // Mobile one-frame edge triggers
  private touchJumpQueued = false;
  private touchPunchQueued = false;
  private touchKickQueued = false;
  private touchDodgeQueued = false;
  private touchSpecialQueued = false;

  // Bound DOM listeners for clean teardown
  private readonly onKeyDownBound: (e: KeyboardEvent) => void;
  private readonly onKeyUpBound: (e: KeyboardEvent) => void;
  private readonly onWindowBlurBound: () => void;
  private readonly onWindowPointerMoveBound: (e: PointerEvent) => void;
  private readonly onWindowPointerUpBound: (e: PointerEvent) => void;
  private readonly onWindowPointerCancelBound: (e: PointerEvent) => void;
  private readonly onContextMenuBound: (e: MouseEvent) => void;

  private readonly onLeftPadPointerDownBound: (e: PointerEvent) => void;
  private readonly onJumpPointerDownBound: (e: PointerEvent) => void;
  private readonly onPunchPointerDownBound: (e: PointerEvent) => void;
  private readonly onKickPointerDownBound: (e: PointerEvent) => void;
  private readonly onDodgePointerDownBound: (e: PointerEvent) => void;
  private readonly onSpecialPointerDownBound: (e: PointerEvent) => void;

  private readonly onJumpClickFallbackBound: (e: MouseEvent) => void;
  private readonly onPunchClickFallbackBound: (e: MouseEvent) => void;
  private readonly onKickClickFallbackBound: (e: MouseEvent) => void;
  private readonly onDodgeClickFallbackBound: (e: MouseEvent) => void;
  private readonly onSpecialClickFallbackBound: (e: MouseEvent) => void;

  private readonly onMenuBtnClickBound: (e: MouseEvent) => void;
  private readonly onAvatarBtnClickBound: (e: MouseEvent) => void;
  private readonly onAiModeClickBound: (e: MouseEvent) => void;
  private readonly onRematchClickBound: (e: MouseEvent) => void;
  private readonly onToggleTouchClickBound: (e: MouseEvent) => void;

  private readonly onCloseMenuClickBound: (e: MouseEvent) => void;
  private readonly onCloseAvatarClickBound: (e: MouseEvent) => void;
  private readonly onModeArenaClickBound: (e: MouseEvent) => void;
  private readonly onModeJourneyClickBound: (e: MouseEvent) => void;
  private readonly onModeHordeClickBound: (e: MouseEvent) => void;
  private readonly onMenuModalClickBound: (e: MouseEvent) => void;
  private readonly onAvatarModalClickBound: (e: MouseEvent) => void;
  private readonly onSkillModalClickBound: (e: MouseEvent) => void;
  private readonly onConfirmSkillsClickBound: (e: MouseEvent) => void;

  private readonly onSceneDestroyBound: () => void;

  constructor(scene: Phaser.Scene, callbacks?: HudCallbacks) {
    this.scene = scene;
    this.callbacks = callbacks;

    this.dom = {
      p1Name: document.getElementById('p1-name'),
      p1SkillLevel: document.getElementById('p1-skill-level'),
      p1HpText: document.getElementById('p1-hp-text'),
      p1HpTrack: document.getElementById('p1-hp-track'),
      p1HpGhost: document.getElementById('p1-hp-ghost'),
      p1HpFill: document.getElementById('p1-hp-fill'),
      p1StaminaFill: document.getElementById('p1-stamina-fill'),
      p1XpValue: document.getElementById('p1-xp-value'),
      p1CpTrack: document.getElementById('p1-cp-track'),
      p1CpFill: document.getElementById('p1-cp-fill'),
      p1CpText: document.getElementById('p1-cp-text'),
      p1SpecialsStars: document.getElementById('p1-specials-stars'),
      p1PathChip: document.getElementById('p1-path-chip'),
      p1StatusRow: document.getElementById('p1-status-row'),
      p1Combo: document.getElementById('p1-combo'),

      p2Name: document.getElementById('p2-name'),
      p2HpText: document.getElementById('p2-hp-text'),
      p2HpTrack: document.getElementById('p2-hp-track'),
      p2HpGhost: document.getElementById('p2-hp-ghost'),
      p2HpFill: document.getElementById('p2-hp-fill'),
      p2StaminaFill: document.getElementById('p2-stamina-fill'),
      p2CpTrack: document.getElementById('p2-cp-track'),
      p2CpFill: document.getElementById('p2-cp-fill'),
      p2CpText: document.getElementById('p2-cp-text'),
      p2SpecialsStars: document.getElementById('p2-specials-stars'),
      p2StatusRow: document.getElementById('p2-status-row'),
      p2Combo: document.getElementById('p2-combo'),

      hudRound: document.getElementById('hud-round'),
      hudZoom: document.getElementById('hud-zoom'),
      hudDistance: document.getElementById('hud-distance'),
      roundBanner: document.getElementById('round-banner'),
      roundBannerText: document.getElementById('round-banner-text'),

      notebookToast: document.getElementById('notebook-toast'),
      notebookToastText: document.getElementById('notebook-toast-text'),

      btnMenu: document.getElementById('btn-menu') as HTMLButtonElement | null,
      btnAvatar: document.getElementById('btn-avatar') as HTMLButtonElement | null,
      btnAiMode: document.getElementById('btn-ai-mode') as HTMLButtonElement | null,
      btnRematch: document.getElementById('btn-rematch') as HTMLButtonElement | null,
      btnToggleTouch: document.getElementById('btn-toggle-touch') as HTMLButtonElement | null,

      touchControls: document.getElementById('touch-controls'),
      leftThumbPad: document.getElementById('left-thumb-pad'),
      leftThumbNub: document.getElementById('left-thumb-nub'),
      btnTouchJump: document.getElementById('btn-touch-jump') as HTMLButtonElement | null,
      btnTouchPunch: document.getElementById('btn-touch-punch') as HTMLButtonElement | null,
      btnTouchKick: document.getElementById('btn-touch-kick') as HTMLButtonElement | null,
      btnTouchDodge: document.getElementById('btn-touch-dodge') as HTMLButtonElement | null,
      btnTouchSpecial: document.getElementById('btn-touch-special') as HTMLButtonElement | null,

      menuModal: document.getElementById('notebook-menu-modal'),
      btnCloseMenu: document.getElementById('btn-close-menu') as HTMLButtonElement | null,
      btnModeArena: document.getElementById('btn-mode-arena') as HTMLButtonElement | null,
      btnModeJourney: document.getElementById('btn-mode-journey') as HTMLButtonElement | null,
      btnModeHorde: document.getElementById('btn-mode-horde') as HTMLButtonElement | null,

      avatarModal: document.getElementById('avatar-modal'),
      btnCloseAvatar: document.getElementById('btn-close-avatar') as HTMLButtonElement | null,

      skillAllocModal: document.getElementById('skill-alloc-modal'),
      skillPointsRemaining: document.getElementById('skill-points-remaining'),
      skillUnusedCpNote: document.getElementById('skill-unused-cp-note'),
      btnConfirmSkills: document.getElementById('btn-confirm-skills') as HTMLButtonElement | null,
    };

    this.cache = {
      p1Name: '',
      p1SkillLevel: '',
      p1HpText: '',
      p1HpWidth: '',
      p1LowHp: false,
      p1StaminaWidth: '',
      p1XpValue: '',
      p1CpWidth: '',
      p1CpText: '',
      p1CpReady: false,
      p1SpecialsText: '',
      p1HasSpecials: false,
      p1SpecialBtnReady: false,
      p1PathText: '',
      p1StatusKey: '',
      p1ComboText: '',
      p1ComboVisible: false,

      p2Name: '',
      p2HpText: '',
      p2HpWidth: '',
      p2LowHp: false,
      p2StaminaWidth: '',
      p2CpWidth: '',
      p2CpText: '',
      p2CpReady: false,
      p2SpecialsText: '',
      p2HasSpecials: false,
      p2StatusKey: '',
      p2ComboText: '',
      p2ComboVisible: false,

      roundText: '',
      zoomText: '',
      distanceText: '',
      bannerText: '',
      bannerVisible: false,
      aiModeLabel: '',
    };

    this.onKeyDownBound = (e: KeyboardEvent): void => this.handleKeyDown(e);
    this.onKeyUpBound = (e: KeyboardEvent): void => this.handleKeyUp(e);
    this.onWindowBlurBound = (): void => this.resetAllInputs();
    this.onWindowPointerMoveBound = (e: PointerEvent): void => this.handleWindowPointerMove(e);
    this.onWindowPointerUpBound = (e: PointerEvent): void => this.handleWindowPointerUp(e);
    this.onWindowPointerCancelBound = (e: PointerEvent): void => this.handleWindowPointerCancel(e);
    this.onContextMenuBound = (e: MouseEvent): void => e.preventDefault();

    this.onLeftPadPointerDownBound = (e: PointerEvent): void => this.handleLeftPadPointerDown(e);
    this.onJumpPointerDownBound = (e: PointerEvent): void => this.handleJumpPointerDown(e);
    this.onPunchPointerDownBound = (e: PointerEvent): void => this.handlePunchPointerDown(e);
    this.onKickPointerDownBound = (e: PointerEvent): void => this.handleKickPointerDown(e);
    this.onDodgePointerDownBound = (e: PointerEvent): void => this.handleDodgePointerDown(e);
    this.onSpecialPointerDownBound = (e: PointerEvent): void => this.handleSpecialPointerDown(e);

    this.onJumpClickFallbackBound = (): void => {
      if (!this.isModalOpen() && performance.now() - this.lastPointerStamp > 350) {
        this.touchJumpQueued = true;
      }
    };
    this.onPunchClickFallbackBound = (): void => {
      if (!this.isModalOpen() && performance.now() - this.lastPointerStamp > 350) {
        this.touchPunchQueued = true;
      }
    };
    this.onKickClickFallbackBound = (): void => {
      if (!this.isModalOpen() && performance.now() - this.lastPointerStamp > 350) {
        this.touchKickQueued = true;
      }
    };
    this.onDodgeClickFallbackBound = (): void => {
      if (!this.isModalOpen() && performance.now() - this.lastPointerStamp > 350) {
        this.touchDodgeQueued = true;
      }
    };
    this.onSpecialClickFallbackBound = (): void => {
      if (!this.isModalOpen() && performance.now() - this.lastPointerStamp > 350) {
        this.touchSpecialQueued = true;
      }
    };

    this.onMenuBtnClickBound = (e: MouseEvent): void => {
      (e.currentTarget as HTMLElement | null)?.blur();
      if (this.menuModalOpen) {
        this.hideMainMenu();
      } else {
        this.showMainMenu();
      }
    };

    this.onAvatarBtnClickBound = (e: MouseEvent): void => {
      (e.currentTarget as HTMLElement | null)?.blur();
      if (this.avatarModalOpen) {
        this.hideAvatarDrawer();
      } else {
        this.showAvatarDrawer();
      }
    };

    this.onAiModeClickBound = (e: MouseEvent): void => {
      (e.currentTarget as HTMLElement | null)?.blur();
      this.callbacks?.onCycleAiMode();
    };

    this.onRematchClickBound = (e: MouseEvent): void => {
      (e.currentTarget as HTMLElement | null)?.blur();
      this.callbacks?.onResetMatch();
    };

    this.onToggleTouchClickBound = (e: MouseEvent): void => {
      (e.currentTarget as HTMLElement | null)?.blur();
      this.toggleTouchControls();
    };

    this.onCloseMenuClickBound = (): void => {
      this.hideMainMenu();
    };

    this.onCloseAvatarClickBound = (): void => {
      this.hideAvatarDrawer();
    };

    this.onModeArenaClickBound = (): void => {
      const arenaMode = GAME_MODES.arena;
      this.hideMainMenu();
      if (arenaMode.playableInTestLevel) {
        this.onSelectArenaCallback?.('arena');
      }
      this.showToast('1v1 Arena Active — persistent Skills carry across rounds & modes!');
    };

    this.onModeJourneyClickBound = (): void => {
      const journey = GAME_MODES.journey;
      if (!journey.playableInTestLevel) {
        this.showToast(
          'Journey Mode queued for Milestone 3 — train your persistent Skills in 1v1 Arena!',
        );
      }
    };

    this.onModeHordeClickBound = (): void => {
      const horde = GAME_MODES.horde;
      if (!horde.playableInTestLevel) {
        this.showToast(
          'Horde Mode queued for Milestone 4 — sharpen your build & path in 1v1 Arena!',
        );
      }
    };

    this.onMenuModalClickBound = (e: MouseEvent): void => {
      if (e.target === this.dom.menuModal) {
        this.hideMainMenu();
        return;
      }
      this.handleProfileBenchClick(e.target);
    };

    this.onAvatarModalClickBound = (e: MouseEvent): void => {
      if (e.target === this.dom.avatarModal) {
        this.hideAvatarDrawer();
        return;
      }
      this.handleProfileBenchClick(e.target);
    };

    this.onSkillModalClickBound = (e: MouseEvent): void => {
      this.handleSkillStepClick(e.target);
    };

    this.onConfirmSkillsClickBound = (): void => {
      this.confirmSkillAllocation();
    };

    this.onSceneDestroyBound = (): void => {
      this.destroy();
    };

    this.attachListeners();
    this.syncTouchVisibilityDom();
    this.renderProfileControls();
  }

  /**
   * Returns true whenever any notebook overlay modal (`menu`, `avatar`, or `skill-alloc`) is open.
   */
  public isModalOpen(): boolean {
    return this.menuModalOpen || this.avatarModalOpen || this.skillModalOpen;
  }

  /**
   * Polls the merged keyboard + mobile touch input snapshot for the current frame,
   * then clears one-frame `*JustPressed` flags.
   * When any modal is open, returns a neutral InputState so UI interactions never punch in the background.
   */
  public poll(): InputState {
    if (this.isModalOpen()) {
      this.clearQueuedEdgeTriggers();
      return createNeutralInputState();
    }

    const moveX = this.computeEffectiveMoveX();
    const kbAimY = this.computeKeyboardAimY();
    const aimY = kbAimY !== 0 ? kbAimY : this.touchAimY;
    const kbCrouch = this.downKeysHeld.size > 0 || this.ctrlKeysHeld.size > 0;

    const state: InputState = {
      moveX,
      aimY,
      jumpJustPressed: this.kbJumpQueued || this.touchJumpQueued,
      crouchHeld: kbCrouch || this.touchCrouchHeld,
      punchJustPressed: this.kbPunchQueued || this.touchPunchQueued,
      kickJustPressed: this.kbKickQueued || this.touchKickQueued,
      dodgeJustPressed: this.kbDodgeQueued || this.touchDodgeQueued,
      specialJustPressed: this.kbSpecialQueued || this.touchSpecialQueued,
      blockHeld: this.keyLHeld || this.dodgeTouchPointers.size > 0,
    };

    this.clearQueuedEdgeTriggers();
    return state;
  }

  /**
   * Synchronizes active swatches, head/armor toggles, combat path buttons, and stat summary pills
   * across both `#notebook-menu-modal` and `#avatar-modal`.
   */
  public syncProfileState(
    appearance: AvatarAppearance,
    path: CombatPath,
    stats: SkillStats,
  ): void {
    this.profileAppearance = { ...appearance };
    this.profilePath = path;
    this.profileStats = { ...stats };
    this.renderProfileControls();
  }

  /**
   * Opens the Notebook Mode Selector & Fighter Lab modal (`#notebook-menu-modal`).
   */
  public showMainMenu(onSelectArena?: (mode: GameMode) => void): void {
    if (this.skillModalOpen) {
      return;
    }
    if (onSelectArena) {
      this.onSelectArenaCallback = onSelectArena;
    }
    if (this.avatarModalOpen) {
      this.avatarModalOpen = false;
      if (this.dom.avatarModal) {
        this.dom.avatarModal.hidden = true;
      }
    }
    this.menuModalOpen = true;
    if (this.dom.menuModal) {
      this.dom.menuModal.hidden = false;
    }
    this.renderProfileControls();
    this.resetAllInputs();
  }

  /**
   * Closes the Notebook Mode Selector modal.
   */
  public hideMainMenu(): void {
    this.menuModalOpen = false;
    if (this.dom.menuModal) {
      this.dom.menuModal.hidden = true;
    }
    this.resetAllInputs();
  }

  /**
   * Opens the standalone Avatar & Combat Path customizer drawer (`#avatar-modal`).
   */
  public showAvatarDrawer(): void {
    if (this.skillModalOpen) {
      return;
    }
    if (this.menuModalOpen) {
      this.menuModalOpen = false;
      if (this.dom.menuModal) {
        this.dom.menuModal.hidden = true;
      }
    }
    this.avatarModalOpen = true;
    if (this.dom.avatarModal) {
      this.dom.avatarModal.hidden = false;
    }
    this.renderProfileControls();
    this.resetAllInputs();
  }

  /**
   * Closes the standalone Avatar & Combat Path customizer drawer.
   */
  public hideAvatarDrawer(): void {
    this.avatarModalOpen = false;
    if (this.dom.avatarModal) {
      this.dom.avatarModal.hidden = true;
    }
    this.resetAllInputs();
  }

  /**
   * Opens the end-of-round Skill Point Allocation modal (`#skill-alloc-modal`).
   */
  public showSkillAllocation(prompt: SkillAllocationPrompt): void {
    this.menuModalOpen = false;
    this.avatarModalOpen = false;
    if (this.dom.menuModal) {
      this.dom.menuModal.hidden = true;
    }
    if (this.dom.avatarModal) {
      this.dom.avatarModal.hidden = true;
    }

    this.skillModalOpen = true;
    this.activeSkillPrompt = prompt;
    this.pendingSkillAdds = {
      speed: 0,
      strength: 0,
      endurance: 0,
      intuition: 0,
    };

    this.renderSkillAllocationModal();
    if (this.dom.skillAllocModal) {
      this.dom.skillAllocModal.hidden = false;
    }
    this.resetAllInputs();
  }

  /**
   * Displays a non-blocking sketched notebook toast banner below the HUD for ~2.4s.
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
   * Diffs and updates top notebook HUD bars, Combat Points meters, Path/Hobble badges,
   * callouts, and transient banners without layout thrashing.
   */
  public updateHud(snapshot: HudSnapshot): void {
    // Player 1 Name & Skill Level
    if (snapshot.p1Name !== this.cache.p1Name) {
      this.cache.p1Name = snapshot.p1Name;
      if (this.dom.p1Name) {
        this.dom.p1Name.textContent = snapshot.p1Name;
      }
    }

    const p1SkillStr = String(snapshot.p1SkillLevel);
    if (p1SkillStr !== this.cache.p1SkillLevel) {
      this.cache.p1SkillLevel = p1SkillStr;
      if (this.dom.p1SkillLevel) {
        this.dom.p1SkillLevel.textContent = p1SkillStr;
      }
    }

    // Player 1 HP
    const p1ClampedHp = Math.max(0, Math.ceil(snapshot.p1Hp));
    const p1Max = Math.max(1, Math.round(snapshot.p1MaxHp));
    const p1HpText = `${p1ClampedHp}/${p1Max}`;
    if (p1HpText !== this.cache.p1HpText) {
      this.cache.p1HpText = p1HpText;
      if (this.dom.p1HpText) {
        this.dom.p1HpText.textContent = p1HpText;
      }
    }

    const p1HpPct = Math.max(0, Math.min(100, (snapshot.p1Hp / p1Max) * 100));
    const p1HpWidth = `${p1HpPct.toFixed(1)}%`;
    if (p1HpWidth !== this.cache.p1HpWidth) {
      this.cache.p1HpWidth = p1HpWidth;
      if (this.dom.p1HpFill) {
        this.dom.p1HpFill.style.width = p1HpWidth;
      }
      if (this.dom.p1HpGhost) {
        this.dom.p1HpGhost.style.width = p1HpWidth;
      }
      if (this.dom.p1HpTrack) {
        this.dom.p1HpTrack.setAttribute('aria-valuenow', String(Math.round(p1HpPct)));
      }
    }

    const p1LowHp = p1HpPct > 0 && p1HpPct <= 25;
    if (p1LowHp !== this.cache.p1LowHp) {
      this.cache.p1LowHp = p1LowHp;
      this.dom.p1HpTrack?.classList.toggle('is-low-hp', p1LowHp);
    }

    // Player 1 Stamina & XP
    const p1StamPct = Math.max(0, Math.min(100, snapshot.p1Stamina));
    const p1StamWidth = `${p1StamPct.toFixed(1)}%`;
    if (p1StamWidth !== this.cache.p1StaminaWidth) {
      this.cache.p1StaminaWidth = p1StamWidth;
      if (this.dom.p1StaminaFill) {
        this.dom.p1StaminaFill.style.width = p1StamWidth;
      }
    }

    const p1XpStr = String(Math.floor(snapshot.p1Xp));
    if (p1XpStr !== this.cache.p1XpValue) {
      this.cache.p1XpValue = p1XpStr;
      if (this.dom.p1XpValue) {
        this.dom.p1XpValue.textContent = p1XpStr;
      }
    }

    // Player 1 Combat Points & Stored Specials
    const p1CpInt = Math.max(0, Math.floor(snapshot.p1CombatPoints));
    const p1CpPct = Math.max(0, Math.min(100, (snapshot.p1CombatPoints / SPECIAL_COST) * 100));
    const p1CpWidth = `${p1CpPct.toFixed(1)}%`;
    if (p1CpWidth !== this.cache.p1CpWidth) {
      this.cache.p1CpWidth = p1CpWidth;
      if (this.dom.p1CpFill) {
        this.dom.p1CpFill.style.width = p1CpWidth;
      }
      if (this.dom.p1CpTrack) {
        this.dom.p1CpTrack.setAttribute('aria-valuenow', String(Math.round(p1CpPct)));
      }
    }

    const p1CpReady = p1CpInt >= SPECIAL_COST || snapshot.p1SpecialReady;
    const p1CpText =
      p1CpInt >= SPECIAL_COST
        ? `SPECIAL READY! (${p1CpInt}/${SPECIAL_COST})`
        : snapshot.p1SpecialReady
          ? `CP ${p1CpInt}/${SPECIAL_COST} \u2022 SPECIAL READY!`
          : `CP ${p1CpInt}/${SPECIAL_COST}`;
    if (p1CpText !== this.cache.p1CpText) {
      this.cache.p1CpText = p1CpText;
      if (this.dom.p1CpText) {
        this.dom.p1CpText.textContent = p1CpText;
      }
    }
    if (p1CpReady !== this.cache.p1CpReady) {
      this.cache.p1CpReady = p1CpReady;
      this.dom.p1CpTrack?.classList.toggle('is-ready', p1CpReady);
      this.dom.p1CpText?.classList.toggle('is-ready', p1CpReady);
    }

    const p1StarsCount = Math.max(0, Math.floor(snapshot.p1StoredSpecials));
    const p1SpecialsText = `\u2605\u00d7${p1StarsCount}`;
    if (p1SpecialsText !== this.cache.p1SpecialsText) {
      this.cache.p1SpecialsText = p1SpecialsText;
      if (this.dom.p1SpecialsStars) {
        this.dom.p1SpecialsStars.textContent = p1SpecialsText;
      }
    }
    const p1HasSpecials = p1StarsCount > 0;
    if (p1HasSpecials !== this.cache.p1HasSpecials) {
      this.cache.p1HasSpecials = p1HasSpecials;
      this.dom.p1SpecialsStars?.classList.toggle('has-stars', p1HasSpecials);
    }

    if (snapshot.p1SpecialReady !== this.cache.p1SpecialBtnReady) {
      this.cache.p1SpecialBtnReady = snapshot.p1SpecialReady;
      this.dom.btnTouchSpecial?.classList.toggle('is-ready', snapshot.p1SpecialReady);
    }

    // Player 1 Active Path & Hobble / Status Chips
    const p1PathText = `Path: ${snapshot.p1PathLabel || 'Lv1 Brawler'}`;
    if (p1PathText !== this.cache.p1PathText) {
      this.cache.p1PathText = p1PathText;
      if (this.dom.p1PathChip) {
        this.dom.p1PathChip.textContent = p1PathText;
      }
    }

    const p1Statuses = this.collectStatusBadges(snapshot.p1Hobbles, snapshot.p1SpeedBoostMs);
    const p1StatusKey = p1Statuses.join('|');
    if (p1StatusKey !== this.cache.p1StatusKey) {
      this.cache.p1StatusKey = p1StatusKey;
      this.renderStatusRow(this.dom.p1StatusRow, p1Statuses);
    }

    // Player 1 Combo Callout
    const p1ComboVisible = snapshot.p1Combo >= 2;
    if (p1ComboVisible) {
      const p1ComboText = `${snapshot.p1Combo}x COMBO!`;
      if (p1ComboText !== this.cache.p1ComboText) {
        this.cache.p1ComboText = p1ComboText;
        if (this.dom.p1Combo) {
          this.dom.p1Combo.textContent = p1ComboText;
        }
      }
    }
    if (p1ComboVisible !== this.cache.p1ComboVisible) {
      this.cache.p1ComboVisible = p1ComboVisible;
      this.dom.p1Combo?.classList.toggle('is-visible', p1ComboVisible);
    }

    // Player 2 Name & HP
    if (snapshot.p2Name !== this.cache.p2Name) {
      this.cache.p2Name = snapshot.p2Name;
      if (this.dom.p2Name) {
        this.dom.p2Name.textContent = snapshot.p2Name;
      }
    }

    const p2ClampedHp = Math.max(0, Math.ceil(snapshot.p2Hp));
    const p2Max = Math.max(1, Math.round(snapshot.p2MaxHp));
    const p2HpText = `${p2ClampedHp}/${p2Max}`;
    if (p2HpText !== this.cache.p2HpText) {
      this.cache.p2HpText = p2HpText;
      if (this.dom.p2HpText) {
        this.dom.p2HpText.textContent = p2HpText;
      }
    }

    const p2HpPct = Math.max(0, Math.min(100, (snapshot.p2Hp / p2Max) * 100));
    const p2HpWidth = `${p2HpPct.toFixed(1)}%`;
    if (p2HpWidth !== this.cache.p2HpWidth) {
      this.cache.p2HpWidth = p2HpWidth;
      if (this.dom.p2HpFill) {
        this.dom.p2HpFill.style.width = p2HpWidth;
      }
      if (this.dom.p2HpGhost) {
        this.dom.p2HpGhost.style.width = p2HpWidth;
      }
      if (this.dom.p2HpTrack) {
        this.dom.p2HpTrack.setAttribute('aria-valuenow', String(Math.round(p2HpPct)));
      }
    }

    const p2LowHp = p2HpPct > 0 && p2HpPct <= 25;
    if (p2LowHp !== this.cache.p2LowHp) {
      this.cache.p2LowHp = p2LowHp;
      this.dom.p2HpTrack?.classList.toggle('is-low-hp', p2LowHp);
    }

    // Player 2 Stamina
    const p2StamPct = Math.max(0, Math.min(100, snapshot.p2Stamina));
    const p2StamWidth = `${p2StamPct.toFixed(1)}%`;
    if (p2StamWidth !== this.cache.p2StaminaWidth) {
      this.cache.p2StaminaWidth = p2StamWidth;
      if (this.dom.p2StaminaFill) {
        this.dom.p2StaminaFill.style.width = p2StamWidth;
      }
    }

    // Player 2 Combat Points & Status Chips
    const p2CpInt = Math.max(0, Math.floor(snapshot.p2CombatPoints));
    const p2CpPct = Math.max(0, Math.min(100, (snapshot.p2CombatPoints / SPECIAL_COST) * 100));
    const p2CpWidth = `${p2CpPct.toFixed(1)}%`;
    if (p2CpWidth !== this.cache.p2CpWidth) {
      this.cache.p2CpWidth = p2CpWidth;
      if (this.dom.p2CpFill) {
        this.dom.p2CpFill.style.width = p2CpWidth;
      }
      if (this.dom.p2CpTrack) {
        this.dom.p2CpTrack.setAttribute('aria-valuenow', String(Math.round(p2CpPct)));
      }
    }

    const p2StarsCount = Math.max(0, Math.floor(snapshot.p2StoredSpecials));
    const p2CpReady = p2CpInt >= SPECIAL_COST || p2StarsCount > 0;
    const p2CpText =
      p2CpInt >= SPECIAL_COST
        ? `SPECIAL READY! (${p2CpInt}/${SPECIAL_COST})`
        : `CP ${p2CpInt}/${SPECIAL_COST}`;
    if (p2CpText !== this.cache.p2CpText) {
      this.cache.p2CpText = p2CpText;
      if (this.dom.p2CpText) {
        this.dom.p2CpText.textContent = p2CpText;
      }
    }
    if (p2CpReady !== this.cache.p2CpReady) {
      this.cache.p2CpReady = p2CpReady;
      this.dom.p2CpTrack?.classList.toggle('is-ready', p2CpReady);
      this.dom.p2CpText?.classList.toggle('is-ready', p2CpReady);
    }

    const p2SpecialsText = `\u2605\u00d7${p2StarsCount}`;
    if (p2SpecialsText !== this.cache.p2SpecialsText) {
      this.cache.p2SpecialsText = p2SpecialsText;
      if (this.dom.p2SpecialsStars) {
        this.dom.p2SpecialsStars.textContent = p2SpecialsText;
      }
    }
    const p2HasSpecials = p2StarsCount > 0;
    if (p2HasSpecials !== this.cache.p2HasSpecials) {
      this.cache.p2HasSpecials = p2HasSpecials;
      this.dom.p2SpecialsStars?.classList.toggle('has-stars', p2HasSpecials);
    }

    const p2Statuses = this.collectStatusBadges(snapshot.p2Hobbles, 0);
    const p2StatusKey = p2Statuses.join('|');
    if (p2StatusKey !== this.cache.p2StatusKey) {
      this.cache.p2StatusKey = p2StatusKey;
      this.renderStatusRow(this.dom.p2StatusRow, p2Statuses);
    }

    // Player 2 Combo Callout
    const p2ComboVisible = snapshot.p2Combo >= 2;
    if (p2ComboVisible) {
      const p2ComboText = `${snapshot.p2Combo}x COMBO!`;
      if (p2ComboText !== this.cache.p2ComboText) {
        this.cache.p2ComboText = p2ComboText;
        if (this.dom.p2Combo) {
          this.dom.p2Combo.textContent = p2ComboText;
        }
      }
    }
    if (p2ComboVisible !== this.cache.p2ComboVisible) {
      this.cache.p2ComboVisible = p2ComboVisible;
      this.dom.p2Combo?.classList.toggle('is-visible', p2ComboVisible);
    }

    // Center Round, Zoom, Distance, AI Mode & Transient Banner
    if (snapshot.roundText !== this.cache.roundText) {
      this.cache.roundText = snapshot.roundText;
      if (this.dom.hudRound) {
        this.dom.hudRound.textContent = snapshot.roundText;
      }
    }

    const zoomText = `${snapshot.zoom.toFixed(2)}x`;
    if (zoomText !== this.cache.zoomText) {
      this.cache.zoomText = zoomText;
      if (this.dom.hudZoom) {
        this.dom.hudZoom.textContent = zoomText;
      }
    }

    const distanceText = `${Math.round(snapshot.distance)}px`;
    if (distanceText !== this.cache.distanceText) {
      this.cache.distanceText = distanceText;
      if (this.dom.hudDistance) {
        this.dom.hudDistance.textContent = distanceText;
      }
    }

    if (snapshot.aiModeLabel !== this.cache.aiModeLabel) {
      this.cache.aiModeLabel = snapshot.aiModeLabel;
      if (this.dom.btnAiMode) {
        this.dom.btnAiMode.textContent = snapshot.aiModeLabel;
      }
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
    this.dom.leftThumbPad?.removeEventListener('pointerdown', this.onLeftPadPointerDownBound);

    this.dom.btnTouchJump?.removeEventListener('pointerdown', this.onJumpPointerDownBound);
    this.dom.btnTouchJump?.removeEventListener('click', this.onJumpClickFallbackBound);

    this.dom.btnTouchPunch?.removeEventListener('pointerdown', this.onPunchPointerDownBound);
    this.dom.btnTouchPunch?.removeEventListener('click', this.onPunchClickFallbackBound);

    this.dom.btnTouchKick?.removeEventListener('pointerdown', this.onKickPointerDownBound);
    this.dom.btnTouchKick?.removeEventListener('click', this.onKickClickFallbackBound);

    this.dom.btnTouchDodge?.removeEventListener('pointerdown', this.onDodgePointerDownBound);
    this.dom.btnTouchDodge?.removeEventListener('click', this.onDodgeClickFallbackBound);

    this.dom.btnTouchSpecial?.removeEventListener('pointerdown', this.onSpecialPointerDownBound);
    this.dom.btnTouchSpecial?.removeEventListener('click', this.onSpecialClickFallbackBound);

    this.dom.btnMenu?.removeEventListener('click', this.onMenuBtnClickBound);
    this.dom.btnAvatar?.removeEventListener('click', this.onAvatarBtnClickBound);
    this.dom.btnAiMode?.removeEventListener('click', this.onAiModeClickBound);
    this.dom.btnRematch?.removeEventListener('click', this.onRematchClickBound);
    this.dom.btnToggleTouch?.removeEventListener('click', this.onToggleTouchClickBound);

    this.dom.btnCloseMenu?.removeEventListener('click', this.onCloseMenuClickBound);
    this.dom.btnCloseAvatar?.removeEventListener('click', this.onCloseAvatarClickBound);
    this.dom.btnModeArena?.removeEventListener('click', this.onModeArenaClickBound);
    this.dom.btnModeJourney?.removeEventListener('click', this.onModeJourneyClickBound);
    this.dom.btnModeHorde?.removeEventListener('click', this.onModeHordeClickBound);
    this.dom.menuModal?.removeEventListener('click', this.onMenuModalClickBound);
    this.dom.avatarModal?.removeEventListener('click', this.onAvatarModalClickBound);
    this.dom.skillAllocModal?.removeEventListener('click', this.onSkillModalClickBound);
    this.dom.btnConfirmSkills?.removeEventListener('click', this.onConfirmSkillsClickBound);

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
    this.dom.leftThumbPad?.addEventListener('pointerdown', this.onLeftPadPointerDownBound, {
      passive: false,
    });

    this.dom.btnTouchJump?.addEventListener('pointerdown', this.onJumpPointerDownBound, {
      passive: false,
    });
    this.dom.btnTouchJump?.addEventListener('click', this.onJumpClickFallbackBound);

    this.dom.btnTouchPunch?.addEventListener('pointerdown', this.onPunchPointerDownBound, {
      passive: false,
    });
    this.dom.btnTouchPunch?.addEventListener('click', this.onPunchClickFallbackBound);

    this.dom.btnTouchKick?.addEventListener('pointerdown', this.onKickPointerDownBound, {
      passive: false,
    });
    this.dom.btnTouchKick?.addEventListener('click', this.onKickClickFallbackBound);

    this.dom.btnTouchDodge?.addEventListener('pointerdown', this.onDodgePointerDownBound, {
      passive: false,
    });
    this.dom.btnTouchDodge?.addEventListener('click', this.onDodgeClickFallbackBound);

    this.dom.btnTouchSpecial?.addEventListener('pointerdown', this.onSpecialPointerDownBound, {
      passive: false,
    });
    this.dom.btnTouchSpecial?.addEventListener('click', this.onSpecialClickFallbackBound);

    this.dom.btnMenu?.addEventListener('click', this.onMenuBtnClickBound);
    this.dom.btnAvatar?.addEventListener('click', this.onAvatarBtnClickBound);
    this.dom.btnAiMode?.addEventListener('click', this.onAiModeClickBound);
    this.dom.btnRematch?.addEventListener('click', this.onRematchClickBound);
    this.dom.btnToggleTouch?.addEventListener('click', this.onToggleTouchClickBound);

    this.dom.btnCloseMenu?.addEventListener('click', this.onCloseMenuClickBound);
    this.dom.btnCloseAvatar?.addEventListener('click', this.onCloseAvatarClickBound);
    this.dom.btnModeArena?.addEventListener('click', this.onModeArenaClickBound);
    this.dom.btnModeJourney?.addEventListener('click', this.onModeJourneyClickBound);
    this.dom.btnModeHorde?.addEventListener('click', this.onModeHordeClickBound);
    this.dom.menuModal?.addEventListener('click', this.onMenuModalClickBound);
    this.dom.avatarModal?.addEventListener('click', this.onAvatarModalClickBound);
    this.dom.skillAllocModal?.addEventListener('click', this.onSkillModalClickBound);
    this.dom.btnConfirmSkills?.addEventListener('click', this.onConfirmSkillsClickBound);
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

  private handleProfileBenchClick(target: EventTarget | null): void {
    if (!(target instanceof HTMLElement)) {
      return;
    }

    const swatchBtn = target.closest<HTMLButtonElement>('[data-swatch-id]');
    if (swatchBtn) {
      const swatchId = swatchBtn.dataset.swatchId;
      const swatch = AVATAR_SWATCHES.find((item) => item.id === swatchId);
      if (swatch) {
        const patch: Partial<AvatarAppearance> = {
          inkColor: swatch.inkColor,
          accentColor: swatch.accentColor,
        };
        this.profileAppearance = { ...this.profileAppearance, ...patch };
        this.renderProfileControls();
        this.callbacks?.onChangeAppearance?.(patch);
      }
      return;
    }

    const headSolidBtn = target.closest<HTMLButtonElement>('[data-head-solid]');
    if (headSolidBtn) {
      const headSolid = headSolidBtn.dataset.headSolid === 'true';
      this.profileAppearance = { ...this.profileAppearance, headSolid };
      this.renderProfileControls();
      this.callbacks?.onChangeAppearance?.({ headSolid });
      return;
    }

    const headgearBtn = target.closest<HTMLButtonElement>('[data-headgear]');
    if (headgearBtn) {
      const rawGear = headgearBtn.dataset.headgear as HeadAccessory | undefined;
      if (rawGear && VALID_HEAD_ACCESSORIES.has(rawGear)) {
        this.profileAppearance = { ...this.profileAppearance, headAccessory: rawGear };
        this.renderProfileControls();
        this.callbacks?.onChangeAppearance?.({ headAccessory: rawGear });
      }
      return;
    }

    const armorBtn = target.closest<HTMLButtonElement>('[data-armor]');
    if (armorBtn) {
      const hasArmor = armorBtn.dataset.armor === 'true';
      this.profileAppearance = { ...this.profileAppearance, hasArmor };
      this.renderProfileControls();
      this.callbacks?.onChangeAppearance?.({ hasArmor });
      return;
    }

    const pathBtn = target.closest<HTMLButtonElement>('[data-combat-path]');
    if (pathBtn) {
      const rawPath = pathBtn.dataset.combatPath as CombatPath | undefined;
      if (rawPath && VALID_COMBAT_PATHS.has(rawPath)) {
        this.profilePath = rawPath;
        this.renderProfileControls();
        this.callbacks?.onChangeCombatPath?.(rawPath);
      }
    }
  }

  private renderProfileControls(): void {
    const activeSwatch = AVATAR_SWATCHES.find(
      (s) => s.inkColor === this.profileAppearance.inkColor,
    );

    const swatchButtons = document.querySelectorAll<HTMLButtonElement>('[data-swatch-id]');
    swatchButtons.forEach((btn) => {
      const selected = activeSwatch ? btn.dataset.swatchId === activeSwatch.id : false;
      btn.classList.toggle('is-selected', selected);
      btn.setAttribute('aria-pressed', String(selected));
    });

    const headSolidButtons = document.querySelectorAll<HTMLButtonElement>('[data-head-solid]');
    headSolidButtons.forEach((btn) => {
      const selected = (btn.dataset.headSolid === 'true') === this.profileAppearance.headSolid;
      btn.classList.toggle('is-selected', selected);
      btn.setAttribute('aria-pressed', String(selected));
    });

    const headgearButtons = document.querySelectorAll<HTMLButtonElement>('[data-headgear]');
    headgearButtons.forEach((btn) => {
      const selected = btn.dataset.headgear === this.profileAppearance.headAccessory;
      btn.classList.toggle('is-selected', selected);
      btn.setAttribute('aria-pressed', String(selected));
    });

    const armorButtons = document.querySelectorAll<HTMLButtonElement>('[data-armor]');
    armorButtons.forEach((btn) => {
      const selected = (btn.dataset.armor === 'true') === this.profileAppearance.hasArmor;
      btn.classList.toggle('is-selected', selected);
      btn.setAttribute('aria-pressed', String(selected));
    });

    const pathButtons = document.querySelectorAll<HTMLButtonElement>('[data-combat-path]');
    pathButtons.forEach((btn) => {
      const selected = btn.dataset.combatPath === this.profilePath;
      btn.classList.toggle('is-selected', selected);
      btn.setAttribute('aria-pressed', String(selected));
    });

    const pathSpec = COMBAT_PATHS[this.profilePath];
    const loadoutText = `${pathSpec.focus} [Capacity: ${pathSpec.smallWeapons} Small / ${pathSpec.largeWeapons} Large Wpns \u2022 ${pathSpec.defenseItems} Defense \u2022 ${pathSpec.throwables} Throwables \u2022 ${pathSpec.magicAbilities} Magic \u2022 ${pathSpec.maxSpecials} Max Specials]`;
    const summaryNodes = document.querySelectorAll<HTMLElement>('.js-path-summary');
    summaryNodes.forEach((node) => {
      node.textContent = loadoutText;
    });

    const statsText = `SPD ${this.profileStats.speed}/${MAX_STAT} \u2022 STR ${this.profileStats.strength}/${MAX_STAT} \u2022 END ${this.profileStats.endurance}/${MAX_STAT} \u2022 INT ${this.profileStats.intuition}/${MAX_STAT}`;
    const statsNodes = document.querySelectorAll<HTMLElement>('.js-profile-stats-summary');
    statsNodes.forEach((node) => {
      node.textContent = statsText;
    });
  }

  private handleSkillStepClick(target: EventTarget | null): void {
    if (!this.skillModalOpen || !this.activeSkillPrompt || !(target instanceof HTMLElement)) {
      return;
    }

    const stepBtn = target.closest<HTMLButtonElement>('[data-skill-stat][data-skill-delta]');
    if (!stepBtn) {
      return;
    }

    const stat = stepBtn.dataset.skillStat as SkillStat | undefined;
    const delta = Number(stepBtn.dataset.skillDelta);
    if (!stat || !SKILL_STAT_KEYS.includes(stat) || Number.isNaN(delta)) {
      return;
    }

    const spent =
      this.pendingSkillAdds.speed +
      this.pendingSkillAdds.strength +
      this.pendingSkillAdds.endurance +
      this.pendingSkillAdds.intuition;
    const remaining = Math.max(0, this.activeSkillPrompt.points - spent);
    const baseVal = this.activeSkillPrompt.currentStats[stat];
    const currentAdded = this.pendingSkillAdds[stat];

    if (delta > 0) {
      if (remaining > 0 && baseVal + currentAdded < MAX_STAT) {
        this.pendingSkillAdds[stat] = currentAdded + 1;
        this.renderSkillAllocationModal();
      }
    } else if (delta < 0) {
      if (currentAdded > 0) {
        this.pendingSkillAdds[stat] = currentAdded - 1;
        this.renderSkillAllocationModal();
      }
    }
  }

  private renderSkillAllocationModal(): void {
    const prompt = this.activeSkillPrompt;
    if (!prompt) {
      return;
    }

    const spent =
      this.pendingSkillAdds.speed +
      this.pendingSkillAdds.strength +
      this.pendingSkillAdds.endurance +
      this.pendingSkillAdds.intuition;
    const remaining = Math.max(0, prompt.points - spent);

    if (this.dom.skillPointsRemaining) {
      this.dom.skillPointsRemaining.textContent = String(remaining);
    }

    if (this.dom.skillUnusedCpNote) {
      this.dom.skillUnusedCpNote.textContent = `Converted unused Combat Points into +${prompt.points} Skill Point${prompt.points === 1 ? '' : 's'} (${Math.max(0, Math.floor(prompt.unusedCombatPoints))} CP carried forward). Skills persist across all rounds & modes!`;
    }

    for (const stat of SKILL_STAT_KEYS) {
      const base = prompt.currentStats[stat];
      const added = this.pendingSkillAdds[stat];
      const total = Math.min(MAX_STAT, base + added);

      const valNode = document.getElementById(`skill-val-${stat}`);
      if (valNode) {
        valNode.textContent = `${total} / ${MAX_STAT}`;
      }

      const addNode = document.getElementById(`skill-add-${stat}`);
      if (addNode) {
        addNode.textContent = added > 0 ? `(+${added})` : '';
      }

      const minusBtn = document.getElementById(
        `btn-skill-minus-${stat}`,
      ) as HTMLButtonElement | null;
      if (minusBtn) {
        minusBtn.disabled = added <= 0;
      }

      const plusBtn = document.getElementById(
        `btn-skill-plus-${stat}`,
      ) as HTMLButtonElement | null;
      if (plusBtn) {
        plusBtn.disabled = remaining <= 0 || total >= MAX_STAT;
      }
    }
  }

  private confirmSkillAllocation(): void {
    if (!this.skillModalOpen) {
      return;
    }
    const prompt = this.activeSkillPrompt;
    const added: SkillStats = { ...this.pendingSkillAdds };

    this.skillModalOpen = false;
    this.activeSkillPrompt = null;
    if (this.dom.skillAllocModal) {
      this.dom.skillAllocModal.hidden = true;
    }
    this.resetAllInputs();

    prompt?.onConfirm(added);
  }

  private handleKeyDown(e: KeyboardEvent): void {
    if (isEditableElement(e.target)) {
      return;
    }

    const code = resolveKeyCode(e);

    if (this.isModalOpen()) {
      if (code === 'Escape') {
        e.preventDefault();
        if (this.menuModalOpen) {
          this.hideMainMenu();
        } else if (this.avatarModalOpen) {
          this.hideAvatarDrawer();
        }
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
        break;

      case 'KeyD':
      case 'ArrowRight':
        this.rightKeysHeld.add(code);
        this.lastHorizontalDir = 1;
        break;

      case 'KeyW':
      case 'ArrowUp':
        this.upKeysHeld.add(code);
        break;

      case 'KeyS':
      case 'ArrowDown':
        this.downKeysHeld.add(code);
        break;

      case 'ControlLeft':
      case 'ControlRight':
        this.ctrlKeysHeld.add(code);
        break;

      case 'Space':
        if (!e.repeat) {
          this.kbJumpQueued = true;
        }
        this.spaceHeld = true;
        this.syncButtonPressedStates();
        break;

      case 'KeyJ':
        if (!e.repeat) {
          this.kbPunchQueued = true;
        }
        this.keyJHeld = true;
        this.syncButtonPressedStates();
        break;

      case 'KeyK':
        if (!e.repeat) {
          this.kbKickQueued = true;
        }
        this.keyKHeld = true;
        this.syncButtonPressedStates();
        break;

      case 'KeyI':
        if (!e.repeat) {
          this.kbSpecialQueued = true;
        }
        this.keyIHeld = true;
        this.syncButtonPressedStates();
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
          this.syncButtonPressedStates();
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
        break;

      case 'KeyD':
      case 'ArrowRight':
        this.rightKeysHeld.delete(code);
        break;

      case 'KeyW':
      case 'ArrowUp':
        this.upKeysHeld.delete(code);
        break;

      case 'KeyS':
      case 'ArrowDown':
        this.downKeysHeld.delete(code);
        break;

      case 'ControlLeft':
      case 'ControlRight':
        this.ctrlKeysHeld.delete(code);
        break;

      case 'Space':
        this.spaceHeld = false;
        this.syncButtonPressedStates();
        break;

      case 'KeyJ':
        this.keyJHeld = false;
        this.syncButtonPressedStates();
        break;

      case 'KeyK':
        this.keyKHeld = false;
        this.syncButtonPressedStates();
        break;

      case 'KeyI':
        this.keyIHeld = false;
        this.syncButtonPressedStates();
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
        this.syncButtonPressedStates();
        break;

      default:
        break;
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
  // MULTI-TOUCH POINTER HANDLERS (ISOLATED BY pointerId)
  // =========================================================================

  private handleLeftPadPointerDown(e: PointerEvent): void {
    if (this.isModalOpen() || this.leftPadPointerId !== null) {
      return;
    }
    e.preventDefault();
    this.lastPointerStamp = performance.now();
    this.leftPadPointerId = e.pointerId;

    if (this.dom.leftThumbPad) {
      try {
        this.dom.leftThumbPad.setPointerCapture(e.pointerId);
      } catch {
        // Synthetic test PointerEvents may not correspond to an active hardware pointer
      }
      this.dom.leftThumbPad.classList.add('is-active');
    }

    this.updateLeftPadVector(e.clientX, e.clientY);
  }

  private handleWindowPointerMove(e: PointerEvent): void {
    if (this.leftPadPointerId !== null && e.pointerId === this.leftPadPointerId) {
      e.preventDefault();
      this.updateLeftPadVector(e.clientX, e.clientY);
    }
  }

  private handleWindowPointerUp(e: PointerEvent): void {
    if (this.leftPadPointerId !== null && e.pointerId === this.leftPadPointerId) {
      this.resetLeftPad();
    }

    let changed = false;
    if (this.jumpTouchPointers.delete(e.pointerId)) {
      changed = true;
    }
    if (this.punchTouchPointers.delete(e.pointerId)) {
      changed = true;
    }
    if (this.kickTouchPointers.delete(e.pointerId)) {
      changed = true;
    }
    if (this.specialTouchPointers.delete(e.pointerId)) {
      changed = true;
    }

    const dodgeRecord = this.dodgeTouchPointers.get(e.pointerId);
    if (dodgeRecord) {
      this.dodgeTouchPointers.delete(e.pointerId);
      const heldDuration = performance.now() - dodgeRecord.downAt;
      if (!this.isModalOpen() && !dodgeRecord.dodgedOnPress && heldDuration <= QUICK_DODGE_TAP_MS) {
        this.touchDodgeQueued = true;
      }
      changed = true;
    }

    if (changed) {
      this.lastPointerStamp = performance.now();
      this.syncButtonPressedStates();
    }
  }

  private handleWindowPointerCancel(e: PointerEvent): void {
    if (this.leftPadPointerId !== null && e.pointerId === this.leftPadPointerId) {
      this.resetLeftPad();
    }

    let changed = false;
    if (this.jumpTouchPointers.delete(e.pointerId)) {
      changed = true;
    }
    if (this.punchTouchPointers.delete(e.pointerId)) {
      changed = true;
    }
    if (this.kickTouchPointers.delete(e.pointerId)) {
      changed = true;
    }
    if (this.specialTouchPointers.delete(e.pointerId)) {
      changed = true;
    }
    if (this.dodgeTouchPointers.delete(e.pointerId)) {
      changed = true;
    }

    if (changed) {
      this.syncButtonPressedStates();
    }
  }

  private updateLeftPadVector(clientX: number, clientY: number): void {
    const pad = this.dom.leftThumbPad;
    if (!pad) {
      return;
    }

    const rect = pad.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) {
      return;
    }

    const cx = rect.left + rect.width * 0.5;
    const cy = rect.top + rect.height * 0.5;
    const halfW = rect.width * 0.5;
    const halfH = rect.height * 0.5;

    const dx = (clientX - cx) / halfW;
    const dy = (clientY - cy) / halfH;

    const dist = Math.hypot(dx, dy);
    const clampScale = dist > 1 ? 1 / dist : 1;
    const maxNubRadius = Math.max(18, halfW - 26);
    const nubX = dx * clampScale * maxNubRadius;
    const nubY = dy * clampScale * maxNubRadius;

    if (this.dom.leftThumbNub) {
      this.dom.leftThumbNub.style.transform = `translate3d(${nubX.toFixed(1)}px, ${nubY.toFixed(1)}px, 0)`;
    }

    const absDx = Math.abs(dx);
    if (absDx < PAD_DEADZONE_X) {
      this.touchMoveX = 0;
    } else {
      const scaled = Math.min(1, (absDx - PAD_DEADZONE_X) / 0.54);
      this.touchMoveX = Math.sign(dx) * Number(scaled.toFixed(3));
    }

    if (dy < PAD_JUMP_FLICK_THRESHOLD) {
      if (!this.touchUpFlickLatched) {
        this.touchJumpQueued = true;
        this.touchUpFlickLatched = true;
      }
    } else if (dy > PAD_JUMP_FLICK_RELEASE) {
      this.touchUpFlickLatched = false;
    }

    if (dy < PAD_AIM_UP_THRESHOLD) {
      this.touchAimY = -1;
      this.touchCrouchHeld = false;
    } else if (dy > PAD_AIM_DOWN_THRESHOLD) {
      this.touchAimY = 1;
      this.touchCrouchHeld = true;
    } else {
      this.touchAimY = 0;
      this.touchCrouchHeld = false;
    }

    pad.classList.toggle('is-aim-up', this.touchAimY < 0);
    pad.classList.toggle('is-aim-down', this.touchAimY > 0);
    pad.classList.toggle('is-move-left', this.touchMoveX < -0.1);
    pad.classList.toggle('is-move-right', this.touchMoveX > 0.1);
  }

  private resetLeftPad(): void {
    this.leftPadPointerId = null;
    this.touchMoveX = 0;
    this.touchAimY = 0;
    this.touchCrouchHeld = false;
    this.touchUpFlickLatched = false;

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

  private handleJumpPointerDown(e: PointerEvent): void {
    if (this.isModalOpen()) {
      return;
    }
    e.preventDefault();
    e.stopPropagation();
    this.lastPointerStamp = performance.now();
    this.jumpTouchPointers.add(e.pointerId);
    this.touchJumpQueued = true;
    this.syncButtonPressedStates();
  }

  private handlePunchPointerDown(e: PointerEvent): void {
    if (this.isModalOpen()) {
      return;
    }
    e.preventDefault();
    e.stopPropagation();
    this.lastPointerStamp = performance.now();
    this.punchTouchPointers.add(e.pointerId);
    this.touchPunchQueued = true;
    this.syncButtonPressedStates();
  }

  private handleKickPointerDown(e: PointerEvent): void {
    if (this.isModalOpen()) {
      return;
    }
    e.preventDefault();
    e.stopPropagation();
    this.lastPointerStamp = performance.now();
    this.kickTouchPointers.add(e.pointerId);
    this.touchKickQueued = true;
    this.syncButtonPressedStates();
  }

  private handleSpecialPointerDown(e: PointerEvent): void {
    if (this.isModalOpen()) {
      return;
    }
    e.preventDefault();
    e.stopPropagation();
    this.lastPointerStamp = performance.now();
    this.specialTouchPointers.add(e.pointerId);
    this.touchSpecialQueued = true;
    this.syncButtonPressedStates();
  }

  private handleDodgePointerDown(e: PointerEvent): void {
    if (this.isModalOpen()) {
      return;
    }
    e.preventDefault();
    e.stopPropagation();
    this.lastPointerStamp = performance.now();
    const moving = this.computeEffectiveMoveX() !== 0;
    if (moving) {
      this.touchDodgeQueued = true;
    }
    this.dodgeTouchPointers.set(e.pointerId, {
      downAt: performance.now(),
      dodgedOnPress: moving,
    });
    this.syncButtonPressedStates();
  }

  private syncButtonPressedStates(): void {
    this.dom.btnTouchJump?.classList.toggle(
      'is-pressed',
      this.spaceHeld || this.jumpTouchPointers.size > 0,
    );
    this.dom.btnTouchPunch?.classList.toggle(
      'is-pressed',
      this.keyJHeld || this.punchTouchPointers.size > 0,
    );
    this.dom.btnTouchKick?.classList.toggle(
      'is-pressed',
      this.keyKHeld || this.kickTouchPointers.size > 0,
    );
    this.dom.btnTouchDodge?.classList.toggle(
      'is-pressed',
      this.keyLHeld || this.dodgeTouchPointers.size > 0,
    );
    this.dom.btnTouchSpecial?.classList.toggle(
      'is-pressed',
      this.keyIHeld || this.specialTouchPointers.size > 0,
    );
  }

  private toggleTouchControls(): void {
    this.touchControlsVisible = !this.touchControlsVisible;
    if (!this.touchControlsVisible) {
      this.resetLeftPad();
      this.jumpTouchPointers.clear();
      this.punchTouchPointers.clear();
      this.kickTouchPointers.clear();
      this.specialTouchPointers.clear();
      this.dodgeTouchPointers.clear();
      this.syncButtonPressedStates();
    }
    this.syncTouchVisibilityDom();
  }

  private syncTouchVisibilityDom(): void {
    this.dom.touchControls?.classList.toggle('is-hidden', !this.touchControlsVisible);
    if (this.dom.btnToggleTouch) {
      this.dom.btnToggleTouch.textContent = this.touchControlsVisible ? 'Touch: ON' : 'Touch: OFF';
      this.dom.btnToggleTouch.setAttribute('aria-pressed', String(this.touchControlsVisible));
      this.dom.btnToggleTouch.classList.toggle('is-on', this.touchControlsVisible);
    }
  }

  private clearQueuedEdgeTriggers(): void {
    this.kbJumpQueued = false;
    this.kbPunchQueued = false;
    this.kbKickQueued = false;
    this.kbDodgeQueued = false;
    this.kbSpecialQueued = false;

    this.touchJumpQueued = false;
    this.touchPunchQueued = false;
    this.touchKickQueued = false;
    this.touchDodgeQueued = false;
    this.touchSpecialQueued = false;
  }

  private resetAllInputs(): void {
    this.leftKeysHeld.clear();
    this.rightKeysHeld.clear();
    this.upKeysHeld.clear();
    this.downKeysHeld.clear();
    this.ctrlKeysHeld.clear();
    this.spaceHeld = false;
    this.keyJHeld = false;
    this.keyKHeld = false;
    this.keyLHeld = false;
    this.keyIHeld = false;
    this.keyLDodgedOnPress = false;

    this.clearQueuedEdgeTriggers();
    this.resetLeftPad();
    this.jumpTouchPointers.clear();
    this.punchTouchPointers.clear();
    this.kickTouchPointers.clear();
    this.specialTouchPointers.clear();
    this.dodgeTouchPointers.clear();
    this.syncButtonPressedStates();
  }
}
