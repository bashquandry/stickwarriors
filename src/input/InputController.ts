import type Phaser from 'phaser';
import type {
  AvatarAppearance,
  CombatPath,
  GameMode,
  HeadAccessory,
  InputState,
  RightStickSector,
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

interface HudDomRefs {
  p1CircleHud: HTMLElement | null;
  p1HpRing: SVGCircleElement | null;
  p1CpRing: SVGCircleElement | null;
  p1HpText: HTMLElement | null;
  p1SpecialsStars: HTMLElement | null;
  p1StatusRow: HTMLElement | null;
  p1Combo: HTMLElement | null;

  p1Name: HTMLElement | null;
  p1SkillLevel: HTMLElement | null;
  p1XpValue: HTMLElement | null;
  p1PathChip: HTMLElement | null;

  p2CircleHud: HTMLElement | null;
  p2HpRing: SVGCircleElement | null;
  p2CpRing: SVGCircleElement | null;
  p2HpText: HTMLElement | null;
  p2SpecialsStars: HTMLElement | null;
  p2StatusRow: HTMLElement | null;
  p2Combo: HTMLElement | null;
  p2Name: HTMLElement | null;

  hudRound: HTMLElement | null;
  hudZoom: HTMLElement | null;
  hudDistance: HTMLElement | null;
  roundBanner: HTMLElement | null;
  roundBannerText: HTMLElement | null;

  notebookToast: HTMLElement | null;
  notebookToastText: HTMLElement | null;

  btnBottomMenu: HTMLButtonElement | null;
  btnAiMode: HTMLButtonElement | null;
  btnRematch: HTMLButtonElement | null;
  btnToggleTouch: HTMLButtonElement | null;

  touchControls: HTMLElement | null;
  leftThumbPad: HTMLElement | null;
  leftThumbNub: HTMLElement | null;

  rightCombatStick: HTMLElement | null;
  rightStickNub: HTMLElement | null;
  rightStickActiveWedge: SVGPathElement | null;
  rightSpecialHoldArc: SVGPathElement | null;
  rightStickSectorLabel: HTMLElement | null;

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
  p1HpOffset: string;
  p1LowHp: boolean;
  p1XpValue: string;
  p1CpOffset: string;
  p1SpecialReady: boolean;
  p1SpecialsText: string;
  p1HasSpecials: boolean;
  p1PathText: string;
  p1StatusKey: string;
  p1ComboText: string;
  p1ComboVisible: boolean;

  p2Name: string;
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

  roundText: string;
  zoomText: string;
  distanceText: string;
  bannerText: string;
  bannerVisible: boolean;
  aiModeLabel: string;
}

interface WedgeSpec {
  startDeg: number;
  endDeg: number;
  label: string;
  tone: 'hit' | 'kick' | 'special' | 'block';
}

const HP_RING_CIRCUMFERENCE = 2 * Math.PI * 22;
const CP_RING_CIRCUMFERENCE = 2 * Math.PI * 16.5;

const QUICK_DODGE_TAP_MS = 180;
const TOAST_DURATION_MS = 2450;

// Left control stick thresholds
const LEFT_STICK_DEADZONE_X = 0.14;
const LEFT_STICK_JUMP_THRESHOLD = -0.48;
const LEFT_STICK_JUMP_REARM = -0.25;
const LEFT_STICK_AIM_UP_THRESHOLD = -0.28;
const LEFT_STICK_CROUCH_THRESHOLD = 0.44;
const LEFT_STICK_DIAG_Y_THRESHOLD = 0.42;
const LEFT_STICK_DIAG_X_THRESHOLD = 0.38;
const LEFT_STICK_DIAG_REARM_Y = 0.28;

// Right control stick thresholds
const RIGHT_STICK_CENTER_BLOCK_MAX = 0.36;
const RIGHT_STICK_REARM_INNER_DIST = 0.38;
const RIGHT_STICK_SECTOR_MIN_DIST = 0.4;
const RIGHT_STICK_SWEEP_MIN_DIST = 0.44;
const RIGHT_STICK_SWEEP_CADENCE_MS = 140;
const RIGHT_SPECIAL_HOLD_MS = 320;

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

const SECTOR_WEDGE_SPECS: Record<RightStickSector, WedgeSpec> = {
  uppercut: { startDeg: -132, endDeg: -108, label: 'Uppercut', tone: 'hit' },
  hook: { startDeg: -154, endDeg: -132, label: 'Hook', tone: 'hit' },
  elbow: { startDeg: -170, endDeg: -154, label: 'Elbow', tone: 'hit' },
  straight_punch: { startDeg: 166, endDeg: 190, label: 'Punch', tone: 'hit' },
  body_shot: { startDeg: 136, endDeg: 166, label: 'Body Shot', tone: 'hit' },
  low_punch: { startDeg: 106, endDeg: 136, label: 'Low Hit', tone: 'hit' },
  high_kick: { startDeg: -72, endDeg: -46, label: 'High Kick', tone: 'kick' },
  higher_kick: { startDeg: -46, endDeg: -16, label: 'Higher Kick', tone: 'kick' },
  straight_kick: { startDeg: -16, endDeg: 14, label: 'Kick', tone: 'kick' },
  lower_kick: { startDeg: 14, endDeg: 34, label: 'Lower Kick', tone: 'kick' },
  leg_kick: { startDeg: 34, endDeg: 50, label: 'Leg Kick', tone: 'kick' },
  low_sweep: { startDeg: 50, endDeg: 63, label: 'Low Sweep', tone: 'kick' },
  stomp: { startDeg: 63, endDeg: 74, label: 'Stomp', tone: 'kick' },
};

const TOP_SPECIAL_WEDGE: WedgeSpec = {
  startDeg: -108,
  endDeg: -72,
  label: 'Hold Special',
  tone: 'special',
};

const BOTTOM_BLOCK_WEDGE: WedgeSpec = {
  startDeg: 74,
  endDeg: 106,
  label: 'Block',
  tone: 'block',
};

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

function classifyRightStickSector(angleDeg: number): RightStickSector | null {
  if (angleDeg >= -108 && angleDeg <= -72) {
    return null;
  }
  if (angleDeg >= 74 && angleDeg <= 106) {
    return null;
  }

  // Left ("Hit") half
  if (angleDeg >= -132 && angleDeg < -108) {
    return 'uppercut';
  }
  if (angleDeg >= -154 && angleDeg < -132) {
    return 'hook';
  }
  if (angleDeg >= -170 && angleDeg < -154) {
    return 'elbow';
  }
  if ((angleDeg >= -180 && angleDeg < -170) || (angleDeg > 166 && angleDeg <= 180)) {
    return 'straight_punch';
  }
  if (angleDeg > 136 && angleDeg <= 166) {
    return 'body_shot';
  }
  if (angleDeg > 106 && angleDeg <= 136) {
    return 'low_punch';
  }

  // Right ("Kick") half
  if (angleDeg > -72 && angleDeg <= -46) {
    return 'high_kick';
  }
  if (angleDeg > -46 && angleDeg <= -16) {
    return 'higher_kick';
  }
  if (angleDeg > -16 && angleDeg <= 14) {
    return 'straight_kick';
  }
  if (angleDeg > 14 && angleDeg <= 34) {
    return 'lower_kick';
  }
  if (angleDeg > 34 && angleDeg <= 50) {
    return 'leg_kick';
  }
  if (angleDeg > 50 && angleDeg <= 63) {
    return 'low_sweep';
  }
  if (angleDeg > 63 && angleDeg < 74) {
    return 'stomp';
  }

  return null;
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
 * Dual-stick radial input controller, compact top circular gauges bridge,
 * consolidated bottom-center menu/settings modal, and end-of-round skill drawer.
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

  // Left Control Stick state (isolated by pointerId)
  private leftPadPointerId: number | null = null;
  private touchMoveX = 0;
  private touchAimY = 0;
  private touchCrouchHeld = false;
  private touchUpFlickLatched = false;
  private touchDownDiagLatchedSign: -1 | 0 | 1 = 0;

  // Right Control Stick state (isolated by pointerId)
  private rightStickPointerId: number | null = null;
  private rightBlockHeld = false;
  private rightStickArmedFromInner = true;
  private rightStickCurrentSector: RightStickSector | null = null;
  private rightStickCurrentDist = 0;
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
      p1CircleHud: document.getElementById('p1-circle-hud'),
      p1HpRing: document.getElementById('p1-hp-ring') as SVGCircleElement | null,
      p1CpRing: document.getElementById('p1-cp-ring') as SVGCircleElement | null,
      p1HpText: document.getElementById('p1-hp-text'),
      p1SpecialsStars: document.getElementById('p1-specials-stars'),
      p1StatusRow: document.getElementById('p1-status-row'),
      p1Combo: document.getElementById('p1-combo'),

      p1Name: document.getElementById('p1-name'),
      p1SkillLevel: document.getElementById('p1-skill-level'),
      p1XpValue: document.getElementById('p1-xp-value'),
      p1PathChip: document.getElementById('p1-path-chip'),

      p2CircleHud: document.getElementById('p2-circle-hud'),
      p2HpRing: document.getElementById('p2-hp-ring') as SVGCircleElement | null,
      p2CpRing: document.getElementById('p2-cp-ring') as SVGCircleElement | null,
      p2HpText: document.getElementById('p2-hp-text'),
      p2SpecialsStars: document.getElementById('p2-specials-stars'),
      p2StatusRow: document.getElementById('p2-status-row'),
      p2Combo: document.getElementById('p2-combo'),
      p2Name: document.getElementById('p2-name'),

      hudRound: document.getElementById('hud-round'),
      hudZoom: document.getElementById('hud-zoom'),
      hudDistance: document.getElementById('hud-distance'),
      roundBanner: document.getElementById('round-banner'),
      roundBannerText: document.getElementById('round-banner-text'),

      notebookToast: document.getElementById('notebook-toast'),
      notebookToastText: document.getElementById('notebook-toast-text'),

      btnBottomMenu: document.getElementById('btn-bottom-menu') as HTMLButtonElement | null,
      btnAiMode: document.getElementById('btn-ai-mode') as HTMLButtonElement | null,
      btnRematch: document.getElementById('btn-rematch') as HTMLButtonElement | null,
      btnToggleTouch: document.getElementById('btn-toggle-touch') as HTMLButtonElement | null,

      touchControls: document.getElementById('touch-controls'),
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
      rightStickSectorLabel: document.getElementById('right-stick-sector-label'),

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
      p1HpOffset: '',
      p1LowHp: false,
      p1XpValue: '',
      p1CpOffset: '',
      p1SpecialReady: false,
      p1SpecialsText: '',
      p1HasSpecials: false,
      p1PathText: '',
      p1StatusKey: '',
      p1ComboText: '',
      p1ComboVisible: false,

      p2Name: '',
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
    this.onRightStickPointerDownBound = (e: PointerEvent): void =>
      this.handleRightStickPointerDown(e);

    this.onMenuBtnClickBound = (e: MouseEvent): void => {
      (e.currentTarget as HTMLElement | null)?.blur();
      if (this.menuModalOpen) {
        this.hideMainMenu();
      } else {
        this.showMainMenu();
      }
    };

    this.onAiModeClickBound = (e: MouseEvent): void => {
      (e.currentTarget as HTMLElement | null)?.blur();
      this.callbacks?.onCycleAiMode();
    };

    this.onRematchClickBound = (e: MouseEvent): void => {
      (e.currentTarget as HTMLElement | null)?.blur();
      this.hideMainMenu();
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
   * Polls the merged keyboard + dual radial control stick snapshot for the current frame,
   * advances the right-stick top Special hold timer and sweep cadence, then clears one-frame flags.
   */
  public poll(): InputState {
    if (this.isModalOpen()) {
      this.clearQueuedEdgeTriggers();
      return createNeutralInputState();
    }

    const now = performance.now();

    // Advance Top Special hold timer (~320ms to reach 1.0)
    let specialHoldProgress = 0;
    if (this.rightStickPointerId !== null && this.rightInSpecialWedge) {
      const dtMs = Math.max(0, now - this.rightSpecialLastTickMs);
      this.rightSpecialLastTickMs = now;
      this.rightSpecialHoldMs += dtMs;
      specialHoldProgress = Math.min(1, this.rightSpecialHoldMs / RIGHT_SPECIAL_HOLD_MS);

      if (specialHoldProgress >= 1 && !this.rightSpecialFiredThisHold) {
        this.rightSpecialFiredThisHold = true;
        this.touchSpecialQueued = true;
      }
      this.syncRightSpecialArcDom(specialHoldProgress);
    }

    // Allow rolled thumb resting in a new attack sector to chain smoothly once 140ms cadence elapses
    if (
      this.rightStickPointerId !== null &&
      !this.rightStickArmedFromInner &&
      this.rightStickCurrentDist >= RIGHT_STICK_SWEEP_MIN_DIST &&
      this.rightStickCurrentSector !== null &&
      this.rightStickCurrentSector !== this.rightStickLastFiredSector &&
      now - this.rightStickLastFireAtMs >= RIGHT_STICK_SWEEP_CADENCE_MS
    ) {
      this.fireRightStickSector(this.rightStickCurrentSector, now);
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
      blockHeld: this.keyLHeld || this.rightBlockHeld,
      rightStickAttack,
      downDiagonalJustPressed: this.kbDownDiagQueued || this.touchDownDiagQueued,
      specialHoldProgress,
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
   * Opens the consolidated Notebook Menu, Settings & Fighter Lab modal (`#notebook-menu-modal`).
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
   * Closes the Notebook Menu & Settings modal.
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
  public updateHud(snapshot: HudSnapshot): void {
    // Player 1 Name, Skill Level, XP & Path (inside consolidated menu modal)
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

    const p1XpStr = String(Math.floor(snapshot.p1Xp));
    if (p1XpStr !== this.cache.p1XpValue) {
      this.cache.p1XpValue = p1XpStr;
      if (this.dom.p1XpValue) {
        this.dom.p1XpValue.textContent = p1XpStr;
      }
    }

    const p1PathText = `Path: ${snapshot.p1PathLabel || 'Lv1 Brawler'}`;
    if (p1PathText !== this.cache.p1PathText) {
      this.cache.p1PathText = p1PathText;
      if (this.dom.p1PathChip) {
        this.dom.p1PathChip.textContent = p1PathText;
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
    const p1SpecialsText = p1StarsCount > 1 ? `\u2605${p1StarsCount}` : '\u2605';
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

    // Player 2 Name & Circular Gauge
    if (snapshot.p2Name !== this.cache.p2Name) {
      this.cache.p2Name = snapshot.p2Name;
      if (this.dom.p2Name) {
        this.dom.p2Name.textContent = snapshot.p2Name;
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
    const p2SpecialsText = p2StarsCount > 1 ? `\u2605${p2StarsCount}` : '\u2605';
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

    // Menu Modal Match Status Readouts & Center Transient Round Banner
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
    this.dom.rightCombatStick?.removeEventListener(
      'pointerdown',
      this.onRightStickPointerDownBound,
    );

    this.dom.btnBottomMenu?.removeEventListener('click', this.onMenuBtnClickBound);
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
    this.dom.rightCombatStick?.addEventListener('pointerdown', this.onRightStickPointerDownBound, {
      passive: false,
    });

    this.dom.btnBottomMenu?.addEventListener('click', this.onMenuBtnClickBound);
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
  // DUAL RADIAL CONTROL STICKS (MULTI-TOUCH ISOLATED BY pointerId)
  // =========================================================================

  private handleLeftPadPointerDown(e: PointerEvent): void {
    if (this.isModalOpen() || this.leftPadPointerId !== null) {
      return;
    }
    e.preventDefault();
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

  private handleRightStickPointerDown(e: PointerEvent): void {
    if (this.isModalOpen() || this.rightStickPointerId !== null) {
      return;
    }
    e.preventDefault();
    this.rightStickPointerId = e.pointerId;
    this.rightStickArmedFromInner = true;
    this.rightStickLastFiredSector = null;

    if (this.dom.rightCombatStick) {
      try {
        this.dom.rightCombatStick.setPointerCapture(e.pointerId);
      } catch {
        // Synthetic test PointerEvents may not correspond to an active hardware pointer
      }
      this.dom.rightCombatStick.classList.add('is-active');
    }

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

    const rawLx = (clientX - cx) / halfW;
    const rawLy = (clientY - cy) / halfH;
    const rawDist = Math.hypot(rawLx, rawLy);
    const clampScale = rawDist > 1 ? 1 / rawDist : 1;

    const lx = rawLx * clampScale;
    const ly = rawLy * clampScale;

    const maxNubRadius = Math.max(18, halfW - 22);
    const nubX = lx * maxNubRadius;
    const nubY = ly * maxNubRadius;

    if (this.dom.leftThumbNub) {
      this.dom.leftThumbNub.style.transform = `translate3d(${nubX.toFixed(1)}px, ${nubY.toFixed(1)}px, 0)`;
    }

    this.touchMoveX = Math.abs(lx) > LEFT_STICK_DEADZONE_X ? Number(lx.toFixed(3)) : 0;

    // Upward Jump / Leap Forward / Backflip
    if (ly < LEFT_STICK_JUMP_THRESHOLD) {
      if (!this.touchUpFlickLatched) {
        this.touchJumpQueued = true;
        this.touchUpFlickLatched = true;
      }
    } else if (ly > LEFT_STICK_JUMP_REARM) {
      this.touchUpFlickLatched = false;
    }

    // Vertical Aim & Downward Crouch
    if (ly > LEFT_STICK_CROUCH_THRESHOLD) {
      this.touchCrouchHeld = true;
      this.touchAimY = 1;
    } else if (ly < LEFT_STICK_AIM_UP_THRESHOLD) {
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
      (ly < LEFT_STICK_DIAG_REARM_Y ||
        (signX !== 0 && signX !== this.touchDownDiagLatchedSign))
    ) {
      this.touchDownDiagLatchedSign = 0;
    }

    if (
      ly > LEFT_STICK_DIAG_Y_THRESHOLD &&
      Math.abs(lx) > LEFT_STICK_DIAG_X_THRESHOLD &&
      signX !== 0 &&
      this.touchDownDiagLatchedSign !== signX
    ) {
      this.touchDownDiagQueued = true;
      this.touchDownDiagLatchedSign = signX;
    }

    pad.classList.toggle('is-aim-up', ly < LEFT_STICK_AIM_UP_THRESHOLD);
    pad.classList.toggle('is-aim-down', ly > LEFT_STICK_DIAG_Y_THRESHOLD);
    pad.classList.toggle('is-move-left', this.touchMoveX < -0.1);
    pad.classList.toggle('is-move-right', this.touchMoveX > 0.1);
  }

  private resetLeftPad(): void {
    this.leftPadPointerId = null;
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
    const stick = this.dom.rightCombatStick;
    if (!stick) {
      return;
    }

    const rect = stick.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) {
      return;
    }

    const cx = rect.left + rect.width * 0.5;
    const cy = rect.top + rect.height * 0.5;
    const halfW = rect.width * 0.5;
    const halfH = rect.height * 0.5;

    const rawRx = (clientX - cx) / halfW;
    const rawRy = (clientY - cy) / halfH;
    const rawDist = Math.hypot(rawRx, rawRy);
    const dist = Math.min(1, rawDist);
    const clampScale = rawDist > 1 ? 1 / rawDist : 1;

    const rx = rawRx * clampScale;
    const ry = rawRy * clampScale;
    const angleDeg = (Math.atan2(rawRy, rawRx) * 180) / Math.PI;

    const maxNubRadius = Math.max(20, halfW - 20);
    const nubX = rx * maxNubRadius;
    const nubY = ry * maxNubRadius;
    if (this.dom.rightStickNub) {
      this.dom.rightStickNub.style.transform = `translate3d(${nubX.toFixed(1)}px, ${nubY.toFixed(1)}px, 0)`;
    }

    // Re-arm inner threshold (< 0.38)
    if (dist < RIGHT_STICK_REARM_INNER_DIST) {
      this.rightStickArmedFromInner = true;
      this.rightStickLastFiredSector = null;
    }

    // Center Circle (< 0.36) OR Bottom Block Wedge (dist >= 0.36 && 74°..106°)
    const inCenterBlock = dist < RIGHT_STICK_CENTER_BLOCK_MAX;
    const inBottomBlock =
      dist >= RIGHT_STICK_CENTER_BLOCK_MAX && angleDeg >= 74 && angleDeg <= 106;
    this.rightBlockHeld = inCenterBlock || inBottomBlock;
    stick.classList.toggle('is-blocking', this.rightBlockHeld);

    // Top Special Hold Wedge (dist >= 0.40 && -108°..-72°)
    const inTopSpecial =
      dist >= RIGHT_STICK_SECTOR_MIN_DIST && angleDeg >= -108 && angleDeg <= -72;
    if (inTopSpecial) {
      if (!this.rightInSpecialWedge) {
        this.rightInSpecialWedge = true;
        this.rightSpecialHoldMs = 0;
        this.rightSpecialFiredThisHold = false;
        this.rightSpecialLastTickMs = performance.now();
      }
      this.rightStickCurrentSector = null;
      this.rightStickCurrentDist = dist;
      this.rightStickLastFiredSector = null;
      this.renderRightStickHighlight(TOP_SPECIAL_WEDGE, 'Hold Special');
      return;
    }

    if (this.rightInSpecialWedge) {
      this.rightInSpecialWedge = false;
      this.rightSpecialHoldMs = 0;
      this.rightSpecialFiredThisHold = false;
      this.syncRightSpecialArcDom(0);
    }

    if (inCenterBlock) {
      this.rightStickCurrentSector = null;
      this.rightStickCurrentDist = dist;
      this.renderRightStickHighlight(null, 'Block');
      return;
    }

    if (inBottomBlock) {
      this.rightStickCurrentSector = null;
      this.rightStickCurrentDist = dist;
      this.rightStickLastFiredSector = null;
      this.renderRightStickHighlight(BOTTOM_BLOCK_WEDGE, 'Block');
      return;
    }

    if (dist < RIGHT_STICK_SECTOR_MIN_DIST) {
      this.rightStickCurrentSector = null;
      this.rightStickCurrentDist = dist;
      this.renderRightStickHighlight(null, null);
      return;
    }

    const sector = classifyRightStickSector(angleDeg);
    this.rightStickCurrentSector = sector;
    this.rightStickCurrentDist = dist;

    if (!sector) {
      this.renderRightStickHighlight(null, null);
      return;
    }

    const spec = SECTOR_WEDGE_SPECS[sector];
    this.renderRightStickHighlight(spec, spec.label);

    const now = performance.now();
    if (this.rightStickArmedFromInner) {
      this.fireRightStickSector(sector, now);
    } else if (
      dist >= RIGHT_STICK_SWEEP_MIN_DIST &&
      sector !== this.rightStickLastFiredSector &&
      now - this.rightStickLastFireAtMs >= RIGHT_STICK_SWEEP_CADENCE_MS
    ) {
      this.fireRightStickSector(sector, now);
    }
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

  private renderRightStickHighlight(spec: WedgeSpec | null, label: string | null): void {
    const wedgeEl = this.dom.rightStickActiveWedge;
    if (wedgeEl) {
      if (spec) {
        wedgeEl.setAttribute('d', describeAnnularWedge(34, 95, spec.startDeg, spec.endDeg));
        wedgeEl.setAttribute(
          'class',
          `right-stick__active-wedge is-${spec.tone}`,
        );
      } else {
        wedgeEl.setAttribute('d', '');
        wedgeEl.setAttribute('class', 'right-stick__active-wedge');
      }
    }

    const calloutEl = this.dom.rightStickSectorLabel;
    if (calloutEl) {
      if (label) {
        calloutEl.textContent = label;
        calloutEl.hidden = false;
      } else {
        calloutEl.hidden = true;
      }
    }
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
    this.rightBlockHeld = false;
    this.rightStickArmedFromInner = true;
    this.rightStickCurrentSector = null;
    this.rightStickCurrentDist = 0;
    this.rightStickLastFiredSector = null;
    this.rightInSpecialWedge = false;
    this.rightSpecialHoldMs = 0;
    this.rightSpecialFiredThisHold = false;

    if (this.dom.rightStickNub) {
      this.dom.rightStickNub.style.transform = 'translate3d(0px, 0px, 0)';
    }
    if (this.dom.rightCombatStick) {
      this.dom.rightCombatStick.classList.remove('is-active', 'is-blocking');
    }
    this.renderRightStickHighlight(null, null);
    this.syncRightSpecialArcDom(0);
  }

  private toggleTouchControls(): void {
    this.touchControlsVisible = !this.touchControlsVisible;
    if (!this.touchControlsVisible) {
      this.resetLeftPad();
      this.resetRightStick();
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
    this.kbSectorQueued = null;
    this.kbDownDiagQueued = false;

    this.touchJumpQueued = false;
    this.touchPunchQueued = false;
    this.touchKickQueued = false;
    this.touchDodgeQueued = false;
    this.touchSpecialQueued = false;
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
