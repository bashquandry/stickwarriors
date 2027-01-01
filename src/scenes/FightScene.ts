import Phaser from 'phaser';
import type { AttackBox, AvatarAppearance, FightingStyle, GameMode, InputState, MoveLock, StageConfig } from '../types';
import { STYLES } from '../data/styles';
import type { SparringMode } from '../ai/SparringAI';
import { PLACE_PROPS, type PlaceId } from '../data/places';
import { SETS_PER_STYLE, styleLevel } from '../data/career';
import { GRAPPLE_MOVES } from '../data/gameDesign';
import { PlayerProfile } from '../progression/PlayerProfile';
import { TEST_SETTINGS } from '../progression/testSettings';
import { SketchGraphics } from '../rendering/SketchGraphics';
import { NotebookStage } from '../world/NotebookStage';
import { drawPlace } from '../world/drawPlace';
import { ObstacleField } from '../world/Obstacles';
import { ItemPickups } from '../world/ItemPickups';
import { StickFighter } from '../entities/StickFighter';
import { InputController, type PlaceBox } from '../input/InputController';
import { DuelCameraController } from '../camera/DuelCameraController';
import type { Fighter } from '../sim/Fighter';
import { FightSim, type FightEvent } from '../sim/FightSim';
import { FixedStepper, STEP_SEC } from '../sim/FixedStepper';
import { InputLatch } from '../sim/input';

type EventOf<T extends FightEvent['type']> = Extract<FightEvent, { type: T }>;

interface ImpactBurst {
  x: number;
  y: number;
  elapsedSec: number;
  durationSec: number;
  maxRadius: number;
  rays: number;
  primaryColor: number;
  secondaryColor: number;
  seed: number;
  blocked: boolean;
}

interface FloatingCallout {
  textObj: Phaser.GameObjects.Text;
  vx: number;
  vy: number;
  elapsedSec: number;
  durationSec: number;
  baseScale: number;
}

export const PLAYER_TEAM = 1;

/** Sent on the game's events when the player picks online play. */
export const OPEN_ONLINE_EVENT = 'open-online';

/** Scene keys by play mode. */
export const MODE_SCENES: Readonly<Record<GameMode, string>> = {
  career: 'CareerScene',
  arena: 'ArenaScene',
  boxing: 'BoxingScene',
  training: 'TrainingScene',
  horde: 'HordeScene',
  online: 'OnlineScene',
};

/**
 * Everything the play modes share. The fight itself runs in src/sim. This scene feeds it input
 * in fixed steps, draws its state, turns its events into effects, and handles the player's saved
 * profile. Each mode adds its own opponents and flow.
 */
export abstract class FightScene extends Phaser.Scene {
  public readonly stageConfig: StageConfig = {
    worldLeft: -900,
    worldRight: 900,
    groundY: 420,
  };

  public profile!: PlayerProfile;
  public stage!: NotebookStage;
  public obstacles!: ObstacleField;
  public pickups!: ItemPickups;
  public sim!: FightSim;
  public p1!: Fighter;
  public inputController!: InputController;
  public cameraController!: DuelCameraController;

  protected readonly views = new Map<Fighter, StickFighter>();
  /** How many sets of moves each fighter has learned, for the level beside their gauge. */
  protected readonly learned = new Map<Fighter, number>();
  protected bannerText = '';
  protected bannerTimerSec = 0;

  private readonly mode: GameMode;
  private fxGraphics!: Phaser.GameObjects.Graphics;
  private bursts: ImpactBurst[] = [];
  private callouts: FloatingCallout[] = [];
  private calloutSalt = 0;

  /** True while the next step is due but can't run yet. */
  protected isWaiting = false;

  private readonly stepper = new FixedStepper();
  private readonly inputLatch = new InputLatch();

  protected constructor(mode: GameMode) {
    super({ key: MODE_SCENES[mode] });
    this.mode = mode;
  }

  /** Sets up this mode's opponents and starts its first fight. */
  protected abstract startMode(): void;
  /** Runs one fixed step of the fight and shows what happened in it. */
  protected abstract stepFight(playerInput: InputState): void;
  /** Starts this mode over from the beginning. */
  protected abstract restart(): void;
  /** Changes how the computer opponent acts, in modes with a choice. */
  protected changeSparringMode(_mode: SparringMode): void {}
  /** Whether the player can hurt and grab opponents now. */
  protected abstract get isFightOn(): boolean;
  /** The opponent shown on the right-hand gauge. */
  protected abstract get shownOpponent(): Fighter | null;
  protected abstract get roundText(): string;

  /** The small boxes at the top center that say where the player is. */
  protected get place(): readonly PlaceBox[] {
    return [];
  }

  public create(): void {
    this.profile = PlayerProfile.load();

    this.stage = new NotebookStage(this, this.stageConfig, this.placeId);
    drawPlace(this, this.placeId, this.stageConfig);

    const sim = this.createSim();
    this.sim = sim;
    this.obstacles = new ObstacleField(this, this.stageConfig, sim.obstacles);
    this.pickups = new ItemPickups(this, sim.pickups);

    this.p1 = this.createPlayer();
    this.addView(this.p1, this.profile.appearance);

    this.inputController = new InputController(this, this.profile, {
      onStartOver: () => this.restart(),
      onStartMode: (mode: GameMode) => this.startOtherMode(mode),
      onChangeSparringMode: (mode: SparringMode) => this.changeSparringMode(mode),
      onChangeAppearance: (patch: Partial<AvatarAppearance>) => {
        this.profile.setAppearance(patch);
        if (this.canChangeFighter) {
          this.views.get(this.p1)?.setAppearance(this.profile.appearance);
        }
      },
      onChangeStyle: (style: FightingStyle) => {
        this.profile.setStyle(style);
        if (this.canChangeFighter) {
          this.applyProfile();
        }
      },
      drawFighter: (canvas) =>
        StickFighter.drawPortrait(this, canvas, this.profile.appearance, this.profile.style),
    });
    this.inputController.setMode(this.mode, STYLES[this.playerStyle].fistsOnly);

    this.cameraController = new DuelCameraController(this.cameras.main, this.stageConfig);

    this.fxGraphics = this.add.graphics();
    this.fxGraphics.setDepth(26);

    this.startMode();
    this.snapCamera();

    this.scale.on(Phaser.Scale.Events.RESIZE, this.handleResize, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, this.cleanup, this);
    this.events.once(Phaser.Scenes.Events.DESTROY, this.cleanup, this);

    this.pushHudSnapshot();
  }

  public update(time: number, delta: number): void {
    const dtSec = Math.min(delta / 1000, 0.05);

    // Always consume per-frame input edge flags cleanly
    const playerInput = this.inputController.poll();

    this.stage.update(time);

    const isPaused = this.isPaused;
    if (isPaused) {
      this.inputLatch.clear();
    } else {
      this.inputLatch.push(playerInput);
      const steps = this.stepper.advance(dtSec);
      for (let i = 0; i < steps && !this.isPaused; i++) {
        this.isWaiting = !this.canStep;
        if (this.isWaiting) {
          this.stepper.postpone(steps - i);
          break;
        }
        this.stepFight(this.inputLatch.take());
        this.saveStoredSpecials();
      }
      this.updateEffects(dtSec);
    }

    this.drawFight(dtSec, isPaused);
    this.pushHudSnapshot();
  }

  protected createSim(): FightSim {
    return new FightSim(this.stageConfig, { props: PLACE_PROPS[this.placeId] });
  }

  /** Where this fight is. */
  protected get placeId(): PlaceId {
    return 'court';
  }

  /** How the player fights in this mode. */
  protected get playerStyle(): FightingStyle {
    const { profile } = this;
    return profile.isStyleOpen(profile.style) ? profile.style : 'street';
  }

  /** What the player hasn't learned yet. */
  protected get playerLocked(): ReadonlySet<MoveLock> {
    return TEST_SETTINGS.isAllOpen ? new Set() : this.profile.career.lockedIn(this.playerStyle);
  }

  /** Adds the fighter controlled on this device, with their saved progress. */
  protected createPlayer(): Fighter {
    const player = this.sim.addFighter({
      id: 'p1',
      name: 'YOU',
      team: PLAYER_TEAM,
      startX: -180,
      facing: 1,
      style: this.playerStyle,
      stats: this.profile.career.stats,
      locked: this.playerLocked,
      canPerfectBlock: true,
    });
    player.storedSpecials = this.profile.storedSpecials;
    return player;
  }

  protected get isPaused(): boolean {
    return this.inputController.isModalOpen();
  }

  /** False while the fight can't go on yet. Input made in the meantime is kept for later. */
  protected get canStep(): boolean {
    return true;
  }

  /** Whether menu changes to the player's look and style apply to the current fight. */
  protected get canChangeFighter(): boolean {
    return true;
  }

  /** Persists whenever the player gains or spends a stored special charge. */
  protected saveStoredSpecials(): void {
    if (this.p1.storedSpecials !== this.profile.storedSpecials) {
      this.profile.storedSpecials = this.p1.storedSpecials;
      this.profile.save();
    }
  }

  protected showEvents(): void {
    for (const event of this.sim.takeEvents()) {
      this.showEvent(event);
    }
  }

  protected addView(fighter: Fighter, appearance: AvatarAppearance): StickFighter {
    const view = new StickFighter(this, fighter, appearance);
    this.views.set(fighter, view);
    return view;
  }

  protected removeView(fighter: Fighter): void {
    this.views.get(fighter)?.destroy();
    this.views.delete(fighter);
  }

  /** What the camera keeps in view. */
  protected get cameraSubjects(): readonly { readonly x: number; readonly y: number }[] {
    return [...this.views.values()];
  }

  protected snapCamera(): void {
    this.cameraController.snapToFighters(this.sim.fighters);
  }

  private startOtherMode(mode: GameMode): void {
    if (mode === 'online') {
      // The players have to find each other before there is a match to show
      this.game.events.emit(OPEN_ONLINE_EVENT);
    } else {
      this.scene.start(MODE_SCENES[mode]);
    }
  }

  protected drawFight(dtSec: number, isPaused: boolean): void {
    // With no newer step to move toward, fighters are drawn where the latest one left them
    const blend = this.isWaiting ? 1 : this.stepper.blend;
    const { sim } = this;
    // Effects are drawn for the time on screen, which can be just behind the latest step
    const drawnTimeMs = sim.timeMs - (1 - blend) * STEP_SEC * 1000;
    this.obstacles.update(drawnTimeMs);
    this.pickups.update(isPaused ? 0 : dtSec, drawnTimeMs);
    for (const view of this.views.values()) {
      view.draw(blend);
    }
    this.cameraController.update(dtSec, this.cameraSubjects);
    this.cameraController.setCloseUp(
      sim.fighters.some((fighter) => fighter.autoCombo?.isRolling === true),
    );
    this.inputController.setGrappleReady(this.isFightOn && sim.canGrab(this.p1));
    this.inputController.setHolding(this.p1.holdGrip !== null);
  }

  protected showEvent(event: FightEvent): void {
    switch (event.type) {
      case 'strike':
        this.showStrike(event);
        break;
      case 'grapple':
        this.showGrapple(event);
        break;
      case 'hold':
        this.showHold(event);
        break;
      case 'caught':
        this.showCaught(event.catcher, event.x, event.y, 'CAUGHT!');
        break;
      case 'parried':
        this.showCaught(event.defender, event.x, event.y, 'OFF BALANCE!');
        break;
      case 'prop':
        this.showPropHit(event);
        break;
      case 'pickup':
        this.showPickup(event);
        break;
    }
  }

  protected appearanceOf(fighter: Fighter): AvatarAppearance {
    return this.views.get(fighter)?.getAppearance() ?? this.profile.appearance;
  }

  private showPropHit({ fighter, hit }: EventOf<'prop'>): void {
    this.obstacles.showHit(hit);
    if (hit.prop.dents.length > 0) {
      this.cameraController.addShake(6);
      this.spawnCallout(hit.x, hit.y + 22, 'CRUNCH!', '#b45309', true);
      return;
    }
    if (hit.isBroken) {
      const { prop } = hit;
      const { x } = prop;
      const y = this.stageConfig.groundY - 36;
      const { inkColor } = this.appearanceOf(fighter);
      this.cameraController.addShake(5);
      this.spawnImpactBurst(x, y, 38, 9, 0xd97706, inkColor, false);
      this.spawnCallout(x, y - 25, `${prop.kind.toUpperCase()} SMASHED!`, '#b45309', true);
    }
  }

  private showPickup({ fighter, pickup }: EventOf<'pickup'>): void {
    this.pickups.showCollected(pickup);
    const { x, y } = fighter;
    const calloutY = y - 125;
    if (pickup.kind === 'special_charge') {
      this.spawnImpactBurst(x, y - 68, 30, 8, 0xd97706, 0x172554, false);
      this.spawnCallout(x, calloutY, '★ FREE COMBO!', '#d97706', true);
    } else {
      this.spawnImpactBurst(x, y - 68, 28, 7, 0x059669, 0x064e3b, false);
      this.spawnCallout(x, calloutY, 'SPEED BOOST!', '#059669', true);
    }
  }

  /** Gives the player's fighter its saved look, style, power, moves and stored specials. */
  protected applyProfile(): void {
    this.views.get(this.p1)?.setAppearance(this.profile.appearance);
    this.p1.style = this.playerStyle;
    this.p1.applySkillStats(this.profile.career.stats);
    this.p1.locked = this.playerLocked;
    this.learned.set(
      this.p1,
      TEST_SETTINGS.isAllOpen ? SETS_PER_STYLE : this.profile.career.learnedIn(this.playerStyle),
    );
    this.p1.storedSpecials = this.profile.storedSpecials;
  }

  private showGrapple(event: EventOf<'grapple'>): void {
    const { attacker, move, isLastHit, result, x, y } = event;
    const isSlam = GRAPPLE_MOVES[move].isThrow === true;
    const { accentColor, inkColor } = this.appearanceOf(attacker);
    this.spawnImpactBurst(x, y, isSlam ? 50 : 36, isSlam ? 12 : 9, accentColor, inkColor, false);
    if (!isLastHit) {
      if (attacker.holdGrip !== null) {
        this.spawnCallout(x, y - 16, GRAPPLE_MOVES[move].callout, this.hexToCss(accentColor), false);
      }
      this.cameraController.addShake(3.5);
      return;
    }
    this.spawnCallout(x, y - 22, GRAPPLE_MOVES[move].callout, this.hexToCss(accentColor), true);
    if (result.stunned) {
      this.spawnCallout(x, y - 48, 'STUNNED! ★', '#d97706', true);
    }
    this.cameraController.addShake(isSlam ? 10 : 6);
  }

  private showHold({ attacker, victim, change }: EventOf<'hold'>): void {
    const x = (attacker.x + victim.x) / 2;
    if (change === 'broken') {
      const { accentColor, inkColor } = this.appearanceOf(victim);
      this.spawnImpactBurst(x, victim.y - 92, 34, 8, accentColor, inkColor, false);
      this.spawnCallout(x, victim.y - 148, 'BROKE FREE!', this.hexToCss(accentColor), true);
      return;
    }
    const text = victim === this.p1 ? 'TAP FAST TO ESCAPE!' : 'GOT YOU!';
    const { accentColor } = this.appearanceOf(attacker);
    this.spawnCallout(x, victim.y - 158, text, this.hexToCss(accentColor), true, victim === this.p1 ? 1.3 : 0.6);
  }

  private showCaught(catcher: Fighter, x: number, y: number, callout: string): void {
    const { accentColor, inkColor } = this.appearanceOf(catcher);
    this.spawnImpactBurst(x, y, 32, 8, accentColor, inkColor, false);
    this.spawnCallout(x, y - 40, callout, this.hexToCss(accentColor), true);
    this.cameraController.addShake(3.5);
  }

  private showStrike(event: EventOf<'strike'>): void {
    const { attacker, defender, attack, result, heavy, x, y } = event;
    const defenderInk = this.appearanceOf(defender).inkColor;

    if (result.blocked) {
      const burstColor = result.autoBlocked ? 0x0f766e : 0x334155;
      this.spawnImpactBurst(x, y, 26, 7, burstColor, defenderInk, true);
      this.cameraController.addShake(result.autoBlocked ? 2.8 : 2.2);
      if (result.numbedAttacker) {
        this.spawnCallout(x, y - 30, 'IRON ARMS!', '#b45309', false);
      }
      if (result.guardBroken) {
        this.spawnImpactBurst(x, y, 46, 12, 0xdc2626, defenderInk, false);
        this.spawnCallout(x, y - 46, 'GUARD BROKEN!', '#dc2626', true);
        this.cameraController.addShake(6);
      }
      return;
    }

    const { accentColor, inkColor } = this.appearanceOf(attacker);
    if (attack.combo === 'finisher') {
      this.showFinisher(event);
      return;
    }
    const label = this.pickCalloutText(attack);
    this.spawnImpactBurst(
      x,
      y,
      heavy ? 38 : 26,
      heavy ? 9 : 7,
      accentColor,
      inkColor,
      false,
    );
    this.spawnCallout(x, y - 20, label, this.hexToCss(accentColor), heavy);

    if (result.wasOffBalance && !result.stunned) {
      this.spawnCallout(x, y - 46, 'OFF BALANCE!', '#d97706', false);
    }
    if (result.stoodFirm) {
      this.spawnCallout(x, y - 46, 'STOOD FIRM!', '#b45309', false);
    }
    let shake = heavy ? (attack.damage >= 13 ? 8.2 : 5.8) : 3.0;
    if (result.stunned) {
      this.spawnCallout(x, y - 46, 'STUNNED! ★', '#d97706', true);
      shake = Math.max(shake, 9.6);
    } else if (result.hobbleApplied === 'limp') {
      this.spawnCallout(x, y - 44, 'LEG HOBBLED!', '#b45309', false);
    } else if (result.hobbleApplied === 'arm_hurt') {
      this.spawnCallout(x, y - 44, 'ARM DISABLED!', '#b45309', false);
    } else if (result.hobbleApplied === 'slow_react') {
      this.spawnCallout(x, y - 44, 'DAZED!', '#b45309', false);
    }
    this.cameraController.addShake(shake);
  }

  /** The big drawing over the last hit of an auto combo. */
  private showFinisher({ attacker, x, y }: EventOf<'strike'>): void {
    const { accentColor, inkColor } = this.appearanceOf(attacker);
    this.spawnImpactBurst(x, y, 92, 16, 0xd97706, inkColor, false, 0.5);
    this.spawnImpactBurst(x, y, 58, 11, accentColor, 0xfacc15, false, 0.42);
    this.spawnCallout(x, y - 40, STYLES[attacker.style].autoCombo.callout, '#b45309', true, 1.7);
    this.cameraController.addShake(13);
  }

  private pickCalloutText(attack: AttackBox): string {
    this.calloutSalt += 1;
    switch (attack.kind) {
      case 'haymaker':
        return 'HAYMAKER!';
      case 'rising_elbow':
        return 'RISING ELBOW!';
      case 'teep':
        return 'TEEP!';
      case 'slicing_elbow':
        return 'SLICE!';
      case 'chopping_elbow':
        return 'CHOP!';
      case 'long_knee':
        return 'LONG KNEE!';
      case 'shin_high':
      case 'shin_body':
      case 'shin_low':
        return this.calloutSalt % 2 === 0 ? 'THWACK!' : 'WHUMP!';
      case 'flying_spin_kick':
        return 'SPIN KICK!';
      case 'heel_drop':
        return 'HEEL DROP!';
      case 'hammer_fist':
        return 'HAMMER!';
      case 'flying_elbow':
        return 'FLYING ELBOW!';
      case 'dive_punch':
        return 'DIVE!';
      case 'lunge_punch':
        return 'LUNGE!';
      case 'reverse_punch':
        return 'KIAI!';
      case 'knife_hand':
        return 'KNIFE HAND!';
      case 'double_punch':
        return 'DOUBLE!';
      case 'snap_kick':
        return 'SNAP!';
      case 'foot_sweep':
        return 'SWEPT!';
      case 'open_slap':
        return 'SLAP!';
      case 'ear_clap':
        return 'EAR CLAP!';
      case 'diving_headbutt':
        return 'HEADBUTT!';
      case 'cartwheel':
        return 'CARTWHEEL!';
      case 'crescent_kick':
        return 'CRESCENT!';
      case 'compass_kick':
        return 'COMPASS KICK!';
      case 'handstand_kick':
        return 'UPSIDE DOWN!';
      case 'low_spin':
        return 'LOW SPIN!';
      case 'scissor_takedown':
        return 'SCISSORS!';
      case 'flip_kick':
        return 'FLIP KICK!';
      case 'bow_punch':
        return 'BOOM!';
      case 'cannon_fist':
        return 'CANNON FIST!';
      case 'tiger_claw':
        return 'TIGER CLAW!';
      case 'crane_beak':
        return 'CRANE BEAK!';
      case 'tiger_palms':
        return 'TIGER PALMS!';
      case 'low_hammer':
        return 'STAMPED!';
      case 'long_hammer':
        return 'HAMMER!';
      case 'shadow_kick':
        return 'NO SHADOW!';
      case 'tiger_tail':
        return 'TIGER TAIL!';
      case 'lead_hook':
        return 'HOOK!';
      case 'overhand':
        return 'OVERHAND!';
      case 'body_jab':
        return 'OOF!';
      case 'liver_shot':
        return 'LIVER SHOT!';
      case 'crane_wing':
        return 'CRANE WING!';
      case 'windmill_fist':
        return 'WINDMILL!';
      case 'iron_broom':
        return 'IRON BROOM!';
      case 'butterfly_kick':
        return 'BUTTERFLY!';
      case 'donkey_kick':
        return 'DONKEY KICK!';
      case 'jump_back_kick':
        return 'BACK KICK!';
      case 'wheel_kick':
        return 'WHEEL KICK!';
      case 'spin_axe_kick':
        return 'AXE KICK!';
      case 'spin_sweep':
        return 'SWEPT!';
      case 'spin_low_kick':
        return 'CHOPPED!';
      case 'flying_knee':
        return 'FLYING KNEE!';
      case 'double_round_kick':
        return this.calloutSalt % 2 === 0 ? 'ONE!' : 'TWO!';
      case 'axe_kick':
        return 'AXE KICK!';
      case 'cut_kick':
        return 'CUT KICK!';
      case 'tornado_kick':
        return 'TORNADO KICK!';
      case 'back_kick':
        return 'BACK KICK!';
      case 'hook_kick':
        return 'HOOK KICK!';
      case 'two_hand_push':
        return 'PUSH!';
      case 'quick_push':
        return 'BACK OFF!';
      case 'shoulder_push':
        return 'TURNED!';
      case 'arm_pull':
        return 'PULLED IN!';
      case 'body_punch':
        return 'BODY PUNCH!';
      case 'quick_kick':
      case 'quick_high_kick':
        return this.calloutSalt % 2 === 0 ? 'SNAP!' : 'WHAP!';
      case 'uppercut':
        return 'UPPERCUT!';
      case 'hook':
        return 'HOOK!';
      case 'elbow':
        return 'ELBOW!';
      case 'body_shot':
        return 'BODY SHOT!';
      case 'low_punch':
        return 'LOW HIT!';
      case 'air_punch':
        return 'AIR HIT!';
      case 'spinning_backhand':
        return 'BACKHAND!';
      case 'spinning_elbow':
        return 'SPINNING ELBOW!';
      case 'side_kick':
        return 'SIDE KICK!';
      case 'roundhouse_kick':
        return 'ROUNDHOUSE!';
      case 'higher_kick':
        return 'HIGH KICK!';
      case 'lower_kick':
        return 'RIB KICK!';
      case 'leg_kick':
        return 'LEG KICK!';
      case 'low_sweep':
        return 'SWEEP!';
      case 'stomp':
        return 'STOMP!';
      case 'slide_attack':
        return 'SLIDE!';
      case 'high_kick':
      case 'air_kick':
      case 'cross':
        return 'CRACK!';
      case 'front_kick':
        return this.calloutSalt % 2 === 0 ? 'CRACK!' : 'POW!';
      case 'jab':
        return 'POW!';
    }
  }

  protected hexToCss(hexColor: number): string {
    return `#${(hexColor & 0xffffff).toString(16).padStart(6, '0')}`;
  }

  protected spawnImpactBurst(
    x: number,
    y: number,
    maxRadius: number,
    rays: number,
    primaryColor: number,
    secondaryColor: number,
    blocked: boolean,
    durationSec = blocked ? 0.22 : 0.28,
  ): void {
    this.bursts.push({
      x,
      y,
      elapsedSec: 0,
      durationSec,
      maxRadius,
      rays,
      primaryColor,
      secondaryColor,
      seed: Math.floor(this.sim.timeMs * 0.13) + this.bursts.length * 37 + this.calloutSalt * 17,
      blocked,
    });
  }

  protected spawnCallout(
    x: number,
    y: number,
    label: string,
    cssColor: string,
    isHeavy: boolean,
    size = 1,
  ): void {
    // Keep floating impact callouts understated and clutter-free during rapid combos
    while (this.callouts.length >= 3) {
      const oldest = this.callouts.shift();
      oldest?.textObj.destroy();
    }

    this.calloutSalt += 1;
    const jitterX = ((this.calloutSalt * 19) % 14) - 7;
    const tiltDeg = (((this.calloutSalt * 29) % 19) - 9) * 0.5;

    const textObj = this.add.text(x + jitterX, y, label, {
      fontFamily: '"Patrick Hand", "Architects Daughter", "Caveat", cursive, sans-serif',
      fontSize: `${(isHeavy ? 22 : 17) * size}px`,
      fontStyle: 'bold',
      color: cssColor,
      stroke: '#f6f2e7',
      strokeThickness: 3.4,
    });
    textObj.setOrigin(0.5, 0.5);
    textObj.setAngle(tiltDeg);
    textObj.setDepth(28);

    const baseScale = isHeavy ? 1.04 : 0.92;
    textObj.setScale(baseScale * 1.12);

    this.callouts.push({
      textObj,
      vx: jitterX * 1.2,
      vy: isHeavy ? -60 : -46,
      elapsedSec: 0,
      durationSec: (isHeavy ? 0.56 : 0.44) * size,
      baseScale,
    });
  }

  private updateEffects(dtSec: number): void {
    this.fxGraphics.clear();

    for (let i = this.bursts.length - 1; i >= 0; i--) {
      const b = this.bursts[i];
      b.elapsedSec += dtSec;
      if (b.elapsedSec >= b.durationSec) {
        this.bursts.splice(i, 1);
        continue;
      }

      const t = b.elapsedSec / b.durationSec;
      const pop = 1 - Math.pow(1 - t, 3);
      const radius = b.maxRadius * (0.42 + 0.66 * pop);
      const alpha = Math.max(0, 1 - t * t);

      SketchGraphics.sketchBurst(
        this.fxGraphics,
        b.x,
        b.y,
        radius,
        b.rays,
        b.primaryColor,
        b.blocked ? 1.9 : 2.4,
        b.seed,
        alpha,
      );

      if (b.blocked) {
        SketchGraphics.sketchCircle(
          this.fxGraphics,
          b.x,
          b.y,
          radius * 0.72,
          b.secondaryColor,
          1.5,
          b.seed + 11,
          alpha * 0.65,
        );
      } else {
        SketchGraphics.sketchBurst(
          this.fxGraphics,
          b.x,
          b.y,
          radius * 0.52,
          Math.max(5, b.rays - 2),
          b.secondaryColor,
          1.7,
          b.seed + 23,
          alpha * 0.82,
        );
      }
    }

    for (let i = this.callouts.length - 1; i >= 0; i--) {
      const c = this.callouts[i];
      c.elapsedSec += dtSec;
      if (c.elapsedSec >= c.durationSec) {
        c.textObj.destroy();
        this.callouts.splice(i, 1);
        continue;
      }

      const t = c.elapsedSec / c.durationSec;
      c.textObj.x += c.vx * dtSec;
      c.textObj.y += c.vy * dtSec;
      c.vy *= Math.exp(-2.6 * dtSec);

      const settle = t < 0.16 ? Phaser.Math.Linear(1.12, 1.0, t / 0.16) : 1.0;
      c.textObj.setScale(c.baseScale * settle);
      c.textObj.setAlpha(t < 0.55 ? 1 : Math.max(0, 1 - (t - 0.55) / 0.45));
    }
  }

  protected clearEffects(): void {
    this.bursts.length = 0;
    if (this.fxGraphics) {
      this.fxGraphics.clear();
    }
    for (const c of this.callouts) {
      c.textObj.destroy();
    }
    this.callouts.length = 0;
  }

  protected get shownBanner(): string {
    return this.bannerText;
  }

  /** The style level or rank shown beside a fighter's gauge. */
  protected rankOf(fighter: Fighter): string {
    const learned = this.learned.get(fighter) ?? 0;
    return `Level ${styleLevel(learned)}`;
  }

  protected pushHudSnapshot(): void {
    const rival = this.shownOpponent;
    this.inputController.updateHud({
      p1Style: STYLES[this.p1.style].label,
      p1Rank: this.rankOf(this.p1),
      p2Style: rival ? STYLES[rival.style].label : '',
      p2Rank: rival ? this.rankOf(rival) : '',
      p1Hp: Math.max(0, Math.ceil(this.p1.hp)),
      p1MaxHp: this.p1.maxHp,
      p1Stamina: Math.max(0, Math.round(this.p1.stamina)),
      p1Combo: this.p1.comboCount,
      p1CombatPoints: Math.round(this.p1.combatPoints),
      p1StoredSpecials: this.p1.storedSpecials,
      p1SpecialReady: this.p1.canUseSpecial(),
      p1SpeedBoostMs: Math.max(0, Math.round(this.p1.getSpeedBoostMs())),
      p1Hobbles: this.p1.getActiveHobbleLabels(),
      p2Visible: rival !== null,
      p2Hp: Math.max(0, Math.ceil(rival?.hp ?? 0)),
      p2MaxHp: rival?.maxHp ?? 1,
      p2Stamina: Math.max(0, Math.round(rival?.stamina ?? 0)),
      p2Combo: rival?.comboCount ?? 0,
      p2CombatPoints: Math.round(rival?.combatPoints ?? 0),
      p2StoredSpecials: rival?.storedSpecials ?? 0,
      p2Hobbles: rival?.getActiveHobbleLabels() ?? [],
      roundText: this.roundText,
      place: this.place,
      bannerText: this.shownBanner,
    });
  }

  private handleResize(): void {
    if (this.cameraController) {
      this.snapCamera();
    }
  }

  protected cleanup(): void {
    this.scale.off(Phaser.Scale.Events.RESIZE, this.handleResize, this);
    this.clearEffects();
    if (this.inputController) {
      this.inputController.destroy();
    }
    for (const fighter of [...this.views.keys()]) {
      this.removeView(fighter);
    }
    if (this.pickups) {
      this.pickups.destroy();
    }
    if (this.obstacles) {
      this.obstacles.destroy();
    }
    if (this.stage) {
      this.stage.destroy();
    }
  }
}
