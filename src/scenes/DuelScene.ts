import Phaser from 'phaser';
import type { AttackBox, AvatarAppearance, CombatPath, InputState, StageConfig } from '../types';
import { COMBAT_PATHS, MAX_STAT, GRAPPLE_MOVES, POINTS_PER_SKILL_POINT } from '../data/gameDesign';
import { skillPointsFromUnused } from '../progression/CombatPoints';
import { PlayerProfile } from '../progression/PlayerProfile';
import { SketchGraphics } from '../rendering/SketchGraphics';
import { NotebookStage } from '../world/NotebookStage';
import { ObstacleField } from '../world/Obstacles';
import { ItemPickups } from '../world/ItemPickups';
import { StickFighter } from '../entities/StickFighter';
import { SparringAI, type SparringMode } from '../ai/SparringAI';
import { InputController } from '../input/InputController';
import { DuelCameraController } from '../camera/DuelCameraController';
import { ArenaMatch } from '../sim/ArenaMatch';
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

const AI_MODE_SEQUENCE: ReadonlyArray<SparringMode> = ['ai_brawler', 'active_guard', 'dummy'];

const PLAYER_TEAM = 1;
const RIVAL_TEAM = 2;

function rivalAppearance(roundNumber: number): AvatarAppearance {
  // Rival visual progression on Round 2+ (armored torso + hand shapes + helmet)
  return {
    inkColor: 0x7f1d1d,
    accentColor: 0xdc2626,
    headSolid: roundNumber >= 3,
    headAccessory: roundNumber >= 2 ? 'helmet' : 'cap',
    hasArmor: roundNumber >= 2,
  };
}

/**
 * Main 1v1 notebook stick-fighter Arena scene. The fight itself runs in src/sim. This scene
 * feeds it input in fixed steps, draws its state, turns its events into effects, and handles
 * the player's saved profile and between-round Skill allocation.
 */
export class DuelScene extends Phaser.Scene {
  public readonly stageConfig: StageConfig = {
    worldLeft: -900,
    worldRight: 900,
    groundY: 420,
  };

  public profile!: PlayerProfile;
  public stage!: NotebookStage;
  public obstacles!: ObstacleField;
  public pickups!: ItemPickups;
  public match!: ArenaMatch;
  public p1!: Fighter;
  public p2!: Fighter;
  private p1View!: StickFighter;
  private p2View!: StickFighter;
  public sparringAi!: SparringAI;
  public inputController!: InputController;
  public cameraController!: DuelCameraController;

  private fxGraphics!: Phaser.GameObjects.Graphics;
  private bursts: ImpactBurst[] = [];
  private callouts: FloatingCallout[] = [];
  private calloutSalt = 0;

  private readonly stepper = new FixedStepper();
  private readonly inputLatch = new InputLatch();
  private fightBannerTimerSec = 0;
  private bannerText = '';

  public constructor() {
    super({ key: 'DuelScene' });
  }

  public create(): void {
    this.profile = PlayerProfile.load();

    this.stage = new NotebookStage(this, this.stageConfig);

    const sim = new FightSim(this.stageConfig);
    this.obstacles = new ObstacleField(this, this.stageConfig, sim.obstacles);
    this.pickups = new ItemPickups(this, sim.pickups);

    this.p1 = sim.addFighter({
      id: 'p1',
      name: 'YOU',
      team: PLAYER_TEAM,
      startX: -180,
      facing: 1,
      combatPath: this.profile.combatPath,
      stats: this.profile.stats,
      canPerfectBlock: true,
    });
    this.p1.storedSpecials = this.profile.storedSpecials;
    if (this.profile.totalXp > 0) {
      this.p1.skillLevel = 1 + Math.floor(this.profile.totalXp / 100);
      this.p1.xp = this.profile.totalXp % 100;
    }

    this.p2 = sim.addFighter({
      id: 'p2',
      name: 'RIVAL',
      team: RIVAL_TEAM,
      startX: 180,
      facing: -1,
      combatPath: 'fighter',
    });

    this.p1View = new StickFighter(this, this.p1, this.profile.appearance);
    this.p2View = new StickFighter(this, this.p2, rivalAppearance(1));

    this.sparringAi = new SparringAI('ai_brawler');

    this.inputController = new InputController(this, {
      onCycleAiMode: () => this.cycleAiMode(),
      onResetMatch: () => this.resetMatch(),
      onChangeAppearance: (patch: Partial<AvatarAppearance>) => {
        this.profile.setAppearance(patch);
        this.p1View.setAppearance(this.profile.appearance);
        this.inputController.syncProfileState(
          this.profile.appearance,
          this.profile.combatPath,
          this.profile.stats,
        );
        this.pushHudSnapshot();
      },
      onChangeCombatPath: (path: CombatPath) => {
        this.profile.setCombatPath(path);
        this.p1.setCombatPath(path);
        this.p1.storedSpecials = this.profile.storedSpecials;
        this.inputController.syncProfileState(
          this.profile.appearance,
          this.profile.combatPath,
          this.profile.stats,
        );
        this.inputController.showToast(`Path set: ${COMBAT_PATHS[path].label}`);
        this.pushHudSnapshot();
      },
    });

    this.inputController.syncProfileState(
      this.profile.appearance,
      this.profile.combatPath,
      this.profile.stats,
    );

    this.cameraController = new DuelCameraController(this.cameras.main, this.stageConfig);

    this.fxGraphics = this.add.graphics();
    this.fxGraphics.setDepth(26);

    // Start immediately playable in 1v1 Arena Mode without blocking startup behind a modal.
    this.match = new ArenaMatch(sim, [
      { fighter: this.p1, x: -180, facing: 1 },
      { fighter: this.p2, x: 180, facing: -1 },
    ]);
    this.onRoundStart();
    this.cameraController.snapToFighters([this.p1, this.p2]);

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

    const isPaused = this.inputController.isModalOpen();
    if (isPaused) {
      this.inputLatch.clear();
    } else {
      this.inputLatch.push(playerInput);
      const steps = this.stepper.advance(dtSec);
      for (let i = 0; i < steps && !this.inputController.isModalOpen(); i++) {
        this.stepMatch();
      }
      this.updateEffects(dtSec);
    }

    this.drawFight(dtSec, isPaused);
    this.pushHudSnapshot();
  }

  /** Runs one fixed step of the fight and shows what happened in it. */
  private stepMatch(): void {
    const { match } = this;
    const inputs = new Map<string, InputState>([[this.p1.id, this.inputLatch.take()]]);
    if (match.acceptsInput) {
      inputs.set(this.p2.id, this.sparringAi.computeInput(STEP_SEC, this.p2, this.p1));
    }

    const phaseBefore = match.phase;
    const wasFrozen = match.sim.isFrozen;
    match.step(inputs);

    if (match.phase === 'fight' && !wasFrozen && phaseBefore === 'fight') {
      this.fightBannerTimerSec -= STEP_SEC;
      if (this.fightBannerTimerSec <= 0) {
        this.bannerText = '';
      }
    }
    for (const event of match.sim.takeEvents()) {
      this.showEvent(event);
    }
    // Persist whenever P1 gains or spends a stored special charge
    if (this.p1.storedSpecials !== this.profile.storedSpecials) {
      this.profile.storedSpecials = this.p1.storedSpecials;
      this.profile.save();
    }
    if (match.phase !== phaseBefore) {
      if (match.phase === 'ko') {
        this.showKo();
      } else if (match.phase === 'between_rounds') {
        this.finishRound();
      }
    }
  }

  private drawFight(dtSec: number, isPaused: boolean): void {
    const { blend } = this.stepper;
    const { sim } = this.match;
    // Effects are drawn for the time on screen, which can be just behind the latest step
    const drawnTimeMs = sim.timeMs - (1 - blend) * STEP_SEC * 1000;
    this.obstacles.update(drawnTimeMs);
    this.pickups.update(isPaused ? 0 : dtSec, drawnTimeMs);
    this.p1View.draw(blend);
    this.p2View.draw(blend);
    this.cameraController.update(dtSec, [this.p1View, this.p2View]);
    this.inputController.setWeapon(this.p1.armedCyberShots, this.p1.hasGunOut);
    this.inputController.setGrappleReady(this.match.phase === 'fight' && sim.canGrab(this.p1));
  }

  public cycleAiMode(): void {
    const current = this.sparringAi.getMode();
    const currentIdx = AI_MODE_SEQUENCE.indexOf(current);
    const nextMode = AI_MODE_SEQUENCE[(currentIdx + 1) % AI_MODE_SEQUENCE.length];
    this.sparringAi.setMode(nextMode);
    this.pushHudSnapshot();
  }

  public resetMatch(): void {
    // Reset session-only Combat Points while preserving persistent profile stats, path, appearance & stored specials
    this.p1.addCombatPoints(-this.p1.combatPoints);
    this.p2.addCombatPoints(-this.p2.combatPoints);
    this.p2.storedSpecials = 0;
    this.p1.storedSpecials = this.profile.storedSpecials;

    this.match.restart();
    this.onRoundStart();
    this.cameraController.snapToFighters([this.p1, this.p2]);
    this.pushHudSnapshot();
  }

  private showEvent(event: FightEvent): void {
    switch (event.type) {
      case 'strike':
        this.showStrike(event);
        break;
      case 'grapple':
        this.showGrapple(event);
        break;
      case 'crate':
        this.showCrateHit(event);
        break;
      case 'pickup':
        this.showPickup(event);
        break;
    }
  }

  private appearanceOf(fighter: Fighter): AvatarAppearance {
    return (fighter === this.p1 ? this.p1View : this.p2View).getAppearance();
  }

  private showCrateHit({ attacker, hit }: EventOf<'crate'>): void {
    this.obstacles.showCrateHit(hit);
    if (hit.drop) {
      const { x, y } = hit.drop;
      const { inkColor } = this.appearanceOf(attacker);
      this.cameraController.addShake(5);
      this.spawnImpactBurst(x, y, 38, 9, 0xd97706, inkColor, false);
      this.spawnCallout(x, y - 25, 'CRATE SMASHED!', '#b45309', true);
    }
  }

  private showPickup({ fighter, pickup, usable }: EventOf<'pickup'>): void {
    this.pickups.showCollected(pickup);
    const { x, y } = fighter;
    const isPlayer = fighter === this.p1;
    const calloutY = y - 125;
    if (pickup.kind === 'special_charge') {
      this.spawnImpactBurst(x, y - 68, 30, 8, 0xd97706, 0x172554, false);
      this.spawnCallout(x, calloutY, '★ SPECIAL ITEM!', '#d97706', true);
    } else if (pickup.kind === 'speed_boost') {
      this.spawnImpactBurst(x, y - 68, 28, 7, 0x059669, 0x064e3b, false);
      this.spawnCallout(x, calloutY, 'SPEED BOOST!', '#059669', true);
    } else if (usable) {
      this.spawnImpactBurst(x, y - 68, 32, 8, 0x0284c7, 0x172554, false);
      this.spawnCallout(x, calloutY, 'CYBER GUN ARMED!', '#0284c7', true);
      if (isPlayer) {
        this.inputController.showToast('Cyber Gun loaded! Tap the gun button (F) to fire, or swap (Q) to put it away.');
      }
    } else {
      this.cameraController.addShake(3.5);
      this.spawnImpactBurst(x, y - 78, 34, 9, 0xb91c1c, 0x1f2937, false);
      this.spawnCallout(x, calloutY, 'WRONG PATH! *THROWS GUN*', '#b91c1c', true);
      if (isPlayer) {
        this.inputController.showToast('Only Cyber Path can fire Cyber weapons!');
      }
    }
  }

  /** Applies the player's saved build and the rival's look once a round has been set up. */
  private onRoundStart(): void {
    this.clearEffects();
    this.obstacles.reset();
    this.pickups.clear();

    this.p1View.setAppearance(this.profile.appearance);
    this.p1.setCombatPath(this.profile.combatPath);
    this.p1.applySkillStats(this.profile.stats);
    this.p1.storedSpecials = this.profile.storedSpecials;
    this.p2View.setAppearance(rivalAppearance(this.match.roundNumber));

    this.fightBannerTimerSec = 0.65;
    this.bannerText = `${this.getRoundLabel(this.match.roundNumber).toUpperCase()} — FIGHT!`;
  }

  /** Turns unspent Combat Points into Skill Points, then moves on to the next round. */
  private finishRound(): void {
    const { stats } = this.profile;
    const remainingStatCap =
      MAX_STAT * 4 - (stats.speed + stats.strength + stats.endurance + stats.intuition);
    const earnedSkillPts = Math.min(
      Math.max(0, remainingStatCap),
      skillPointsFromUnused(this.p1.combatPoints),
    );
    if (earnedSkillPts <= 0) {
      this.advanceToNextRound();
      return;
    }

    this.p1.addCombatPoints(-earnedSkillPts * POINTS_PER_SKILL_POINT);
    this.pushHudSnapshot();
    this.inputController.showSkillAllocation({
      points: earnedSkillPts,
      currentStats: { ...stats },
      unusedCombatPoints: this.p1.combatPoints,
      onConfirm: (added) => {
        if (this.match.phase !== 'between_rounds') {
          return;
        }
        this.profile.applyStatPoints(added);
        this.inputController.syncProfileState(
          this.profile.appearance,
          this.profile.combatPath,
          this.profile.stats,
        );
        this.advanceToNextRound();
      },
    });
  }

  private advanceToNextRound(): void {
    this.match.startNextRound();
    this.onRoundStart();
    this.pushHudSnapshot();
  }

  private showKo(): void {
    this.fightBannerTimerSec = 0;
    this.cameraController.addShake(10.5);

    this.profile.totalXp = Math.max(0, (this.p1.skillLevel - 1) * 100 + this.p1.xp);
    this.profile.save();

    const winningTeam = this.match.lastWinner;
    if (winningTeam === null) {
      const midX = (this.p1.x + this.p2.x) * 0.5;
      const midY = Math.min(this.p1.y, this.p2.y) - 95;
      this.spawnImpactBurst(midX, midY, 54, 10, 0x1f2937, 0xb91c1c, false);
      this.spawnCallout(midX, midY - 20, 'DOUBLE K.O.!', '#1f2937', true);
      this.bannerText = 'DOUBLE K.O.!';
      return;
    }

    const playerWon = winningTeam === PLAYER_TEAM;
    const loser = playerWon ? this.p2 : this.p1;
    const { accentColor, inkColor } = this.appearanceOf(playerWon ? this.p1 : this.p2);
    this.spawnImpactBurst(loser.x, loser.y - 78, 56, 11, accentColor, inkColor, false);
    this.spawnCallout(
      loser.x,
      loser.y - 115,
      'K.O.!',
      playerWon ? this.hexToCss(accentColor) : '#b91c1c',
      true,
    );
    const matchText = playerWon ? 'K.O.! — YOU WIN THE MATCH!' : 'K.O.! — RIVAL WINS MATCH!';
    this.bannerText = this.match.hasWonMatch(winningTeam) ? matchText : 'K.O.!';
  }

  private showGrapple(event: EventOf<'grapple'>): void {
    const { attacker, move, isLastHit, result, x, y } = event;
    const isSlam = move === 'flip' || move === 'roll_throw';
    const { accentColor, inkColor } = this.appearanceOf(attacker);
    this.spawnImpactBurst(x, y, isSlam ? 50 : 36, isSlam ? 12 : 9, accentColor, inkColor, false);
    if (!isLastHit) {
      this.cameraController.addShake(3.5);
      return;
    }
    this.spawnCallout(x, y - 22, GRAPPLE_MOVES[move].callout, this.hexToCss(accentColor), true);
    if (result.stunned) {
      this.spawnCallout(x, y - 48, 'STUNNED! ★', '#d97706', true);
    }
    this.cameraController.addShake(isSlam ? 10 : 6);
  }

  private showStrike(event: EventOf<'strike'>): void {
    const { attacker, defender, attack, result, heavy, x, y } = event;
    const defenderInk = this.appearanceOf(defender).inkColor;

    if (result.perfectBlock) {
      this.spawnImpactBurst(x, y, 44, 12, 0xfacc15, defenderInk, false);
      this.cameraController.addShake(4.5);
      return;
    }
    if (result.blocked) {
      const burstColor = result.autoBlocked ? 0x0f766e : 0x334155;
      this.spawnImpactBurst(x, y, 26, 7, burstColor, defenderInk, true);
      this.cameraController.addShake(result.autoBlocked ? 2.8 : 2.2);
      return;
    }

    const { accentColor, inkColor } = this.appearanceOf(attacker);
    const label = this.pickCalloutText(attack);
    const isRush = attack.kind === 'special_rush';
    this.spawnImpactBurst(
      x,
      y,
      isRush ? 46 : heavy ? 38 : 26,
      isRush ? 11 : heavy ? 9 : 7,
      accentColor,
      inkColor,
      false,
    );
    this.spawnCallout(x, y - 20, label, this.hexToCss(accentColor), heavy);

    let shake = heavy ? (attack.damage >= 13 ? 8.2 : 5.8) : 3.0;
    if (result.stunned) {
      this.spawnCallout(x, y - 46, 'STUNNED! ★', '#d97706', true);
      shake = Math.max(shake, 9.6);
    } else if (result.hobbleApplied === 'limp') {
      this.spawnCallout(x, y - 44, 'LEG HOBBLED!', '#b45309', false);
    } else if (result.hobbleApplied === 'arm_hurt') {
      this.spawnCallout(x, y - 44, 'ARM DISABLED!', '#b45309', false);
    } else if (result.hobbleApplied === 'slow_react') {
      this.spawnCallout(x, y - 44, 'BLAST DAZED!', '#b45309', false);
    }
    this.cameraController.addShake(shake);
  }

  private pickCalloutText(attack: AttackBox): string {
    this.calloutSalt += 1;
    switch (attack.kind) {
      case 'special_rush':
        return 'HAYMAKER RUSH!';
      case 'cyber_shot':
        return 'ZAP! ★';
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

  private hexToCss(hexColor: number): string {
    return `#${(hexColor & 0xffffff).toString(16).padStart(6, '0')}`;
  }

  private spawnImpactBurst(
    x: number,
    y: number,
    maxRadius: number,
    rays: number,
    primaryColor: number,
    secondaryColor: number,
    blocked: boolean,
  ): void {
    this.bursts.push({
      x,
      y,
      elapsedSec: 0,
      durationSec: blocked ? 0.22 : 0.28,
      maxRadius,
      rays,
      primaryColor,
      secondaryColor,
      seed: Math.floor(this.match.sim.timeMs * 0.13) + this.bursts.length * 37 + this.calloutSalt * 17,
      blocked,
    });
  }

  private spawnCallout(
    x: number,
    y: number,
    label: string,
    cssColor: string,
    isHeavy: boolean,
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
      fontSize: isHeavy ? '22px' : '17px',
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
      durationSec: isHeavy ? 0.56 : 0.44,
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

  private clearEffects(): void {
    this.bursts.length = 0;
    if (this.fxGraphics) {
      this.fxGraphics.clear();
    }
    for (const c of this.callouts) {
      c.textObj.destroy();
    }
    this.callouts.length = 0;
  }

  private getRoundLabel(roundNum: number): string {
    if (roundNum === 1) {
      return 'Round 1';
    }
    if (roundNum === 2) {
      return 'Round 2';
    }
    return 'Final Round';
  }

  private getHudRoundText(): string {
    const { roundNumber } = this.match;
    const label = this.getRoundLabel(roundNumber);
    const p1Wins = this.match.roundsWon(PLAYER_TEAM);
    const p2Wins = this.match.roundsWon(RIVAL_TEAM);
    if (p1Wins === 0 && p2Wins === 0 && roundNumber === 1) {
      return label;
    }
    return `${label} (${p1Wins}-${p2Wins})`;
  }

  private pushHudSnapshot(): void {
    this.inputController.updateHud({
      p1Name: this.p1.name,
      p1Hp: Math.max(0, Math.ceil(this.p1.hp)),
      p1MaxHp: this.p1.maxHp,
      p1Stamina: Math.max(0, Math.round(this.p1.stamina)),
      p1Combo: this.p1.comboCount,
      p1Xp: this.p1.xp,
      p1SkillLevel: this.p1.skillLevel,
      p1CombatPoints: Math.round(this.p1.combatPoints),
      p1StoredSpecials: this.p1.storedSpecials,
      p1SpecialReady: this.p1.canUseSpecial(),
      p1SpeedBoostMs: Math.max(0, Math.round(this.p1.getSpeedBoostMs())),
      p1Hobbles: this.p1.getActiveHobbleLabels(),
      p1PathLabel: COMBAT_PATHS[this.p1.combatPath].label,
      p2Name: this.p2.name,
      p2Hp: Math.max(0, Math.ceil(this.p2.hp)),
      p2MaxHp: this.p2.maxHp,
      p2Stamina: Math.max(0, Math.round(this.p2.stamina)),
      p2Combo: this.p2.comboCount,
      p2CombatPoints: Math.round(this.p2.combatPoints),
      p2StoredSpecials: this.p2.storedSpecials,
      p2Hobbles: this.p2.getActiveHobbleLabels(),
      roundText: this.getHudRoundText(),
      bannerText: this.bannerText,
      zoom: this.cameraController.getCurrentZoom(),
      distance: Math.round(Math.abs(this.p1.x - this.p2.x)),
      aiModeLabel: this.sparringAi.getModeLabel(),
    });
  }

  private handleResize(): void {
    if (this.match && this.cameraController) {
      this.cameraController.snapToFighters([this.p1, this.p2]);
    }
  }

  private cleanup(): void {
    this.scale.off(Phaser.Scale.Events.RESIZE, this.handleResize, this);
    this.clearEffects();
    if (this.inputController) {
      this.inputController.destroy();
    }
    this.p1View?.destroy();
    this.p2View?.destroy();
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
