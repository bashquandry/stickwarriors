import Phaser from 'phaser';
import type {
  AttackBox,
  AvatarAppearance,
  CombatPath,
  GrappleMove,
  InputState,
  StageConfig,
} from '../types';
import { COMBAT_PATHS, MAX_STAT, BASE_MAX_HP, GRAPPLE_MOVES, PERFECT_BLOCK, POINTS_PER_SKILL_POINT } from '../data/gameDesign';
import {
  penaltyForDamage,
  pointsForHit,
  pointsForSuccessfulBlock,
  skillPointsFromUnused,
} from '../progression/CombatPoints';
import { PlayerProfile } from '../progression/PlayerProfile';
import { SketchGraphics } from '../rendering/SketchGraphics';
import { NotebookStage } from '../world/NotebookStage';
import { ObstacleField } from '../world/Obstacles';
import { ItemPickups } from '../world/ItemPickups';
import { StickFighter } from '../entities/StickFighter';
import { SparringAI, type SparringMode } from '../ai/SparringAI';
import { InputController } from '../input/InputController';
import { GrappleSystem } from '../combat/GrappleSystem';
import { DuelCameraController } from '../camera/DuelCameraController';

type RoundPhase = 'intro' | 'fight' | 'ko' | 'skill_alloc';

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

const NEUTRAL_INPUT: InputState = {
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

const AI_MODE_SEQUENCE: ReadonlyArray<SparringMode> = ['ai_brawler', 'active_guard', 'dummy'];

const FIGHTER_COLLISION_HALF_WIDTH = 18;

/**
 * Main 1v1 notebook stick-fighter Arena scene orchestrating persistent player profile,
 * dynamic 2D stage obstacles & item pickups, Combat Points / Specials / Skill allocation,
 * dynamic duel camera, hitstop/impact callout juice, and Best-of-3 round flow.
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
  public p1!: StickFighter;
  public p2!: StickFighter;
  public sparringAi!: SparringAI;
  public inputController!: InputController;
  private grapples!: GrappleSystem;
  public cameraController!: DuelCameraController;

  private fxGraphics!: Phaser.GameObjects.Graphics;
  private bursts: ImpactBurst[] = [];
  private callouts: FloatingCallout[] = [];
  private calloutSalt = 0;

  private roundNumber = 1;
  private p1RoundsWon = 0;
  private p2RoundsWon = 0;
  private phase: RoundPhase = 'intro';
  private phaseTimerSec = 0;
  private fightBannerTimerSec = 0;
  private bannerText = '';
  private hitstopTimerSec = 0;

  public constructor() {
    super({ key: 'DuelScene' });
  }

  public create(): void {
    this.profile = PlayerProfile.load();

    this.stage = new NotebookStage(this, this.stageConfig);
    this.obstacles = new ObstacleField(this, this.stageConfig);
    this.pickups = new ItemPickups(this);

    this.p1 = new StickFighter(this, this.stageConfig, {
      id: 'p1',
      name: 'YOU',
      inkColor: this.profile.appearance.inkColor,
      accentColor: this.profile.appearance.accentColor,
      startX: -180,
      facing: 1,
      maxHp: BASE_MAX_HP,
      appearance: this.profile.appearance,
      combatPath: this.profile.combatPath,
      stats: this.profile.stats,
      canPerfectBlock: true,
    });
    this.p1.storedSpecials = this.profile.storedSpecials;
    if (this.profile.totalXp > 0) {
      this.p1.skillLevel = 1 + Math.floor(this.profile.totalXp / 100);
      this.p1.xp = this.profile.totalXp % 100;
    }

    this.p2 = new StickFighter(this, this.stageConfig, {
      id: 'p2',
      name: 'RIVAL',
      inkColor: 0x7f1d1d,
      accentColor: 0xdc2626,
      startX: 180,
      facing: -1,
      maxHp: BASE_MAX_HP,
      appearance: {
        inkColor: 0x7f1d1d,
        accentColor: 0xdc2626,
        headSolid: false,
        headAccessory: 'cap',
        hasArmor: false,
      },
      combatPath: 'fighter',
    });

    this.sparringAi = new SparringAI('ai_brawler');

    this.inputController = new InputController(this, {
      onCycleAiMode: () => this.cycleAiMode(),
      onResetMatch: () => this.resetMatch(),
      onChangeAppearance: (patch: Partial<AvatarAppearance>) => {
        this.profile.setAppearance(patch);
        this.p1.setAppearance(this.profile.appearance);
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

    this.grapples = new GrappleSystem({
      clampX: (fromX, toX, feetY) =>
        Math.min(
          this.stageConfig.worldRight - 24,
          Math.max(
            this.stageConfig.worldLeft + 24,
            this.obstacles.clampHorizontal(fromX, toX, feetY, FIGHTER_COLLISION_HALF_WIDTH),
          ),
        ),
      onStrike: (attacker, victim, move) => this.resolveGrappleStrike(attacker, victim, move),
    });

    this.fxGraphics = this.add.graphics();
    this.fxGraphics.setDepth(26);

    // Start immediately playable in 1v1 Arena Mode without blocking startup behind a modal.
    this.roundNumber = 1;
    this.p1RoundsWon = 0;
    this.p2RoundsWon = 0;
    this.startRound(true);

    this.scale.on(Phaser.Scale.Events.RESIZE, this.handleResize, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, this.cleanup, this);
    this.events.once(Phaser.Scenes.Events.DESTROY, this.cleanup, this);

    this.pushHudSnapshot();
  }

  public update(time: number, delta: number): void {
    const dtSec = Math.min(delta / 1000, 0.05);

    // Always consume per-frame input edge flags cleanly
    const rawP1Input = this.inputController.poll();

    this.stage.update(time);
    this.obstacles.update(time);

    if (this.inputController.isModalOpen()) {
      this.cameraController.update(dtSec, this.p1, this.p2);
      this.pushHudSnapshot();
      return;
    }

    this.pickups.update(dtSec, time);

    if (this.hitstopTimerSec > 0) {
      if (this.phase === 'fight') {
        this.p1.rememberAttackInput(rawP1Input);
      }
      this.hitstopTimerSec = Math.max(0, this.hitstopTimerSec - dtSec);
      this.cameraController.update(dtSec, this.p1, this.p2);
      this.updateEffects(dtSec);
      this.pushHudSnapshot();
      return;
    }

    this.advanceRoundTimers(dtSec);

    const canAct = this.phase === 'fight';
    const p1Input = canAct ? rawP1Input : NEUTRAL_INPUT;
    const p2Input = canAct ? this.sparringAi.computeInput(dtSec, this.p2, this.p1) : NEUTRAL_INPUT;

    this.stepFighterWithObstacles(this.p1, dtSec, time, p1Input, this.p2.x);
    this.stepFighterWithObstacles(this.p2, dtSec, time, p2Input, this.p1.x);

    // Persist whenever P1 spends a stored special charge
    if (this.p1.storedSpecials !== this.profile.storedSpecials) {
      this.profile.storedSpecials = this.p1.storedSpecials;
      this.profile.save();
    }

    const p1PreSepX = this.p1.x;
    const p2PreSepX = this.p2.x;
    this.applySoftBodySeparation(dtSec);
    this.p1.x = this.obstacles.clampHorizontal(
      p1PreSepX,
      this.p1.x,
      this.p1.y,
      FIGHTER_COLLISION_HALF_WIDTH,
    );
    this.p2.x = this.obstacles.clampHorizontal(
      p2PreSepX,
      this.p2.x,
      this.p2.y,
      FIGHTER_COLLISION_HALF_WIDTH,
    );
    this.cameraController.constrainFighters(this.p1, this.p2);

    if (this.phase === 'fight') {
      this.grapples.update(dtSec * 1000, this.p1, this.p2);
      this.inputController.setGrappleReady(this.grapples.canGrab(this.p1, this.p2));

      this.checkObstacleHit(this.p1, time);
      this.checkObstacleHit(this.p2, time);

      this.checkPickupCollection(this.p1, time);
      this.checkPickupCollection(this.p2, time);

      this.resolveAttack(this.p1, this.p2, time);
      this.resolveAttack(this.p2, this.p1, time);

      if (this.p1.hp <= 0 || this.p2.hp <= 0) {
        this.enterKoPhase(time);
      }
    }

    this.cameraController.update(dtSec, this.p1, this.p2);
    this.updateEffects(dtSec);
    this.pushHudSnapshot();
  }

  public cycleAiMode(): void {
    const current = this.sparringAi.getMode();
    const currentIdx = AI_MODE_SEQUENCE.indexOf(current);
    const nextMode = AI_MODE_SEQUENCE[(currentIdx + 1) % AI_MODE_SEQUENCE.length];
    this.sparringAi.setMode(nextMode);
    this.pushHudSnapshot();
  }

  public resetMatch(): void {
    this.p1RoundsWon = 0;
    this.p2RoundsWon = 0;
    this.roundNumber = 1;

    this.pickups.clear();
    this.obstacles.reset();

    // Reset session-only Combat Points while preserving persistent profile stats, path, appearance & stored specials
    this.p1.addCombatPoints(-this.p1.combatPoints);
    this.p2.addCombatPoints(-this.p2.combatPoints);
    this.p2.storedSpecials = 0;
    this.p1.storedSpecials = this.profile.storedSpecials;

    this.startRound(true);
    this.pushHudSnapshot();
  }

  private stepFighterWithObstacles(
    fighter: StickFighter,
    dtSec: number,
    timeMs: number,
    input: InputState,
    opponentX: number,
  ): void {
    const prevX = fighter.x;
    const prevY = fighter.y;

    fighter.supportY = this.obstacles.getSupportY(
      fighter.x,
      FIGHTER_COLLISION_HALF_WIDTH,
      prevY,
      fighter.y,
    );
    fighter.update(dtSec, timeMs, input, opponentX);

    fighter.x = this.obstacles.clampHorizontal(
      prevX,
      fighter.x,
      fighter.y,
      FIGHTER_COLLISION_HALF_WIDTH,
    );

    fighter.supportY = this.obstacles.getSupportY(
      fighter.x,
      FIGHTER_COLLISION_HALF_WIDTH,
      prevY,
      fighter.y,
    );
    if (
      fighter.supportY !== null &&
      prevY <= fighter.supportY + 14 &&
      fighter.y >= fighter.supportY &&
      fighter.vy >= 0
    ) {
      fighter.y = fighter.supportY;
      fighter.vy = 0;
      fighter.isGrounded = true;
    }
  }

  private checkObstacleHit(attacker: StickFighter, timeMs: number): void {
    const attackBox = attacker.getActiveAttackBox();
    if (!attackBox) {
      return;
    }
    const drop = this.obstacles.hitTest(attackBox);
    if (drop) {
      this.pickups.spawn(drop);
      this.cameraController.addShake(5);
      const app = attacker.getAppearance();
      this.spawnImpactBurst(drop.x, drop.y, 38, 9, 0xd97706, app.inkColor, timeMs, false);
      this.spawnCallout(drop.x, drop.y - 25, 'CRATE SMASHED!', '#b45309', true);
    }
  }

  private checkPickupCollection(fighter: StickFighter, timeMs: number): void {
    const hurt = fighter.getHurtBox();
    if (!hurt) {
      return;
    }
    const item = this.pickups.collect(hurt);
    if (!item) {
      return;
    }

    const calloutY = fighter.y - 125;
    if (item === 'special_charge') {
      fighter.storedSpecials += 1;
      if (fighter === this.p1) {
        this.profile.storedSpecials = this.p1.storedSpecials;
        this.profile.save();
      }
      this.spawnImpactBurst(fighter.x, fighter.y - 68, 30, 8, 0xd97706, 0x172554, timeMs, false);
      this.spawnCallout(fighter.x, calloutY, '★ SPECIAL ITEM!', '#d97706', true);
      return;
    }

    if (item === 'speed_boost') {
      fighter.applySpeedBoost(6500);
      this.spawnImpactBurst(fighter.x, fighter.y - 68, 28, 7, 0x059669, 0x064e3b, timeMs, false);
      this.spawnCallout(fighter.x, calloutY, 'SPEED BOOST!', '#059669', true);
      return;
    }

    if (item === 'cyber_gun') {
      const outcome = fighter.tryPickupWeapon('cyber_gun');
      if (outcome === 'equipped') {
        this.spawnImpactBurst(fighter.x, fighter.y - 68, 32, 8, 0x0284c7, 0x172554, timeMs, false);
        this.spawnCallout(fighter.x, calloutY, 'CYBER GUN ARMED!', '#0284c7', true);
        if (fighter === this.p1) {
          this.inputController.showToast('Cyber Gun armed! Press Special (I) to fire energy shots.');
        }
      } else {
        this.cameraController.addShake(3.5);
        this.spawnImpactBurst(fighter.x, fighter.y - 78, 34, 9, 0xb91c1c, 0x1f2937, timeMs, false);
        this.spawnCallout(fighter.x, calloutY, 'WRONG PATH! *THROWS GUN*', '#b91c1c', true);
        if (fighter === this.p1) {
          this.inputController.showToast('Only Cyber Path can fire Cyber weapons!');
        }
      }
    }
  }

  private startRound(snapCamera: boolean): void {
    this.grapples.cancel();
    this.inputController.setGrappleReady(false);
    this.clearEffects();
    this.hitstopTimerSec = 0;

    this.obstacles.reset();
    this.pickups.clear();

    this.p1.setAppearance(this.profile.appearance);
    this.p1.setCombatPath(this.profile.combatPath);
    this.p1.applySkillStats(this.profile.stats);
    this.p1.storedSpecials = this.profile.storedSpecials;

    // Rival visual progression on Round 2+ (armored torso + hand shapes + helmet)
    if (this.roundNumber >= 2) {
      this.p2.setAppearance({
        inkColor: 0x7f1d1d,
        accentColor: 0xdc2626,
        headSolid: this.roundNumber >= 3,
        headAccessory: 'helmet',
        hasArmor: true,
      });
    } else {
      this.p2.setAppearance({
        inkColor: 0x7f1d1d,
        accentColor: 0xdc2626,
        headSolid: false,
        headAccessory: 'cap',
        hasArmor: false,
      });
    }

    this.p1.supportY = null;
    this.p2.supportY = null;
    this.p1.reset(-180, 1);
    this.p2.reset(180, -1);

    this.cameraController.constrainFighters(this.p1, this.p2);
    if (snapCamera) {
      this.cameraController.snapToFighters(this.p1, this.p2);
    }

    this.phase = 'intro';
    this.phaseTimerSec = 0.6;
    this.fightBannerTimerSec = 0.65;
    this.bannerText = `${this.getRoundLabel(this.roundNumber).toUpperCase()} — FIGHT!`;
  }

  private advanceRoundTimers(dtSec: number): void {
    if (this.phase === 'intro') {
      this.phaseTimerSec -= dtSec;
      if (this.phaseTimerSec <= 0) {
        this.phase = 'fight';
        this.phaseTimerSec = 0;
      }
      return;
    }

    if (this.phase === 'fight') {
      if (this.fightBannerTimerSec > 0) {
        this.fightBannerTimerSec = Math.max(0, this.fightBannerTimerSec - dtSec);
        if (this.fightBannerTimerSec === 0) {
          this.bannerText = '';
        }
      }
      return;
    }

    if (this.phase === 'ko') {
      this.phaseTimerSec -= dtSec;
      if (this.phaseTimerSec <= 0) {
        const remainingStatCap =
          MAX_STAT * 4 -
          (this.profile.stats.speed +
            this.profile.stats.strength +
            this.profile.stats.endurance +
            this.profile.stats.intuition);
        const earnedSkillPts = Math.min(
          Math.max(0, remainingStatCap),
          skillPointsFromUnused(this.p1.combatPoints),
        );

        if (earnedSkillPts > 0) {
          this.phase = 'skill_alloc';
          this.phaseTimerSec = 0;
          this.p1.addCombatPoints(-earnedSkillPts * POINTS_PER_SKILL_POINT);
          this.pushHudSnapshot();

          this.inputController.showSkillAllocation({
            points: earnedSkillPts,
            currentStats: { ...this.profile.stats },
            unusedCombatPoints: this.p1.combatPoints,
            onConfirm: (added) => {
              if (this.phase !== 'skill_alloc') {
                return;
              }
              this.profile.applyStatPoints(added);
              this.p1.applySkillStats(this.profile.stats);
              this.inputController.syncProfileState(
                this.profile.appearance,
                this.profile.combatPath,
                this.profile.stats,
              );
              this.advanceToNextRound();
            },
          });
        } else {
          this.advanceToNextRound();
        }
      }
    }
  }

  private advanceToNextRound(): void {
    if (this.p1RoundsWon >= 2 || this.p2RoundsWon >= 2) {
      this.p1RoundsWon = 0;
      this.p2RoundsWon = 0;
      this.roundNumber = 1;
    } else if (this.roundNumber < 3) {
      this.roundNumber += 1;
    }
    this.startRound(false);
    this.pushHudSnapshot();
  }

  private enterKoPhase(timeMs: number): void {
    this.grapples.cancel();
    this.inputController.setGrappleReady(false);
    this.phase = 'ko';
    this.phaseTimerSec = 2.0;
    this.fightBannerTimerSec = 0;
    this.hitstopTimerSec = 0.085;
    this.cameraController.addShake(10.5);

    this.profile.totalXp = Math.max(0, (this.p1.skillLevel - 1) * 100 + this.p1.xp);
    this.profile.storedSpecials = this.p1.storedSpecials;
    this.profile.save();

    const p1Down = this.p1.hp <= 0;
    const p2Down = this.p2.hp <= 0;
    const p1App = this.p1.getAppearance();
    const p2App = this.p2.getAppearance();

    if (p2Down && !p1Down) {
      this.p1RoundsWon += 1;
      this.p1.setVictory();
      this.spawnImpactBurst(
        this.p2.x,
        this.p2.y - 78,
        56,
        11,
        p1App.accentColor,
        p1App.inkColor,
        timeMs,
        false,
      );
      this.spawnCallout(this.p2.x, this.p2.y - 115, 'K.O.!', this.hexToCss(p1App.accentColor), true);
      this.bannerText = this.p1RoundsWon >= 2 ? 'K.O.! — YOU WIN THE MATCH!' : 'K.O.!';
    } else if (p1Down && !p2Down) {
      this.p2RoundsWon += 1;
      this.p2.setVictory();
      this.spawnImpactBurst(
        this.p1.x,
        this.p1.y - 78,
        56,
        11,
        p2App.accentColor,
        p2App.inkColor,
        timeMs,
        false,
      );
      this.spawnCallout(this.p1.x, this.p1.y - 115, 'K.O.!', '#b91c1c', true);
      this.bannerText = this.p2RoundsWon >= 2 ? 'K.O.! — RIVAL WINS MATCH!' : 'K.O.!';
    } else {
      const midX = (this.p1.x + this.p2.x) * 0.5;
      const midY = Math.min(this.p1.y, this.p2.y) - 95;
      this.spawnImpactBurst(midX, midY, 54, 10, 0x1f2937, 0xb91c1c, timeMs, false);
      this.spawnCallout(midX, midY - 20, 'DOUBLE K.O.!', '#1f2937', true);
      this.bannerText = 'DOUBLE K.O.!';
    }
  }

  /**
   * Gently pushes overlapping fighters apart within 38px so bodies don't stack on one pixel,
   * while allowing clean cross-ups during evasive dodges, rolls, and backflips.
   */
  private applySoftBodySeparation(dtSec: number): void {
    if (
      this.grapples.isActive() ||
      this.p1.action === 'dodge' ||
      this.p2.action === 'dodge' ||
      this.p1.action === 'roll' ||
      this.p2.action === 'roll' ||
      this.p1.action === 'backflip' ||
      this.p2.action === 'backflip' ||
      this.p1.action === 'ko' ||
      this.p2.action === 'ko'
    ) {
      return;
    }

    const minHorizontalSep = 38;
    const verticalDiff = Math.abs(this.p1.y - this.p2.y);
    if (verticalDiff >= 115) {
      return;
    }

    const dx = this.p2.x - this.p1.x;
    const absDx = Math.abs(dx);
    if (absDx >= minHorizontalSep) {
      return;
    }

    const dir = absDx > 0.01 ? (dx > 0 ? 1 : -1) : this.p1.facing;
    const overlap = minHorizontalSep - absDx;
    const push = Math.min(overlap * 0.5, 420 * dtSec + overlap * 0.3);

    this.p1.x -= dir * push;
    this.p2.x += dir * push;
  }

  private resolveGrappleStrike(
    attacker: StickFighter,
    victim: StickFighter,
    move: GrappleMove,
  ): void {
    const spec = GRAPPLE_MOVES[move];
    const isSlam = move === 'flip';
    const hitX = isSlam ? victim.x : (attacker.x + victim.x) * 0.5;
    const hitY = isSlam ? victim.y - 12 : victim.y - (move === 'headbutt' ? 114 : 74);
    const result = victim.receiveHit(
      {
        x: hitX,
        y: hitY,
        width: 1,
        height: 1,
        kind: move,
        aimZone: move === 'headbutt' ? 'high' : 'mid',
        damage: attacker.landGrappleMove(move),
        knockbackX: spec.knockbackX,
        knockbackY: spec.knockbackY,
        hitstunMs: spec.hitstunMs,
        stunDamage: spec.stunDamage,
      },
      attacker.x,
    );

    attacker.addCombatPoints(spec.combatPoints);
    victim.addCombatPoints(-penaltyForDamage(result.damageDealt));

    const { accentColor, inkColor } = attacker.getAppearance();
    this.spawnImpactBurst(hitX, hitY, isSlam ? 50 : 36, isSlam ? 12 : 9, accentColor, inkColor, this.time.now, false);
    this.spawnCallout(hitX, hitY - 22, spec.callout, this.hexToCss(accentColor), true);
    if (result.stunned) {
      this.spawnCallout(hitX, hitY - 48, 'STUNNED! ★', '#d97706', true);
    }
    this.hitstopTimerSec = Math.max(this.hitstopTimerSec, isSlam ? 0.09 : 0.055);
    this.cameraController.addShake(isSlam ? 10 : 6);
  }

  private resolveAttack(attacker: StickFighter, defender: StickFighter, timeMs: number): void {
    if (attacker.hasConnectedCurrentAttack()) {
      return;
    }

    const attack = attacker.getActiveAttackBox();
    if (!attack) {
      return;
    }

    const hurt = defender.getHurtBox();
    if (!hurt) {
      return;
    }

    const overlapLeft = Math.max(attack.x, hurt.x);
    const overlapRight = Math.min(attack.x + attack.width, hurt.x + hurt.width);
    const overlapTop = Math.max(attack.y, hurt.y);
    const overlapBottom = Math.min(attack.y + attack.height, hurt.y + hurt.height);

    if (overlapLeft >= overlapRight || overlapTop >= overlapBottom) {
      return;
    }

    if (this.p1.storedSpecials !== this.profile.storedSpecials) {
      this.profile.storedSpecials = this.p1.storedSpecials;
      this.profile.save();
    }

    attacker.markAttackConnected();
    const result = defender.receiveHit(attack, attacker.x);
    if (!result.landed && !result.blocked) {
      return;
    }

    const hitX = (overlapLeft + overlapRight) * 0.5;
    const hitY = (overlapTop + overlapBottom) * 0.5;
    const defenderApp = defender.getAppearance();
    const attackerApp = attacker.getAppearance();

    if (result.perfectBlock) {
      defender.addCombatPoints(PERFECT_BLOCK.combatPoints);
      attacker.stagger(PERFECT_BLOCK.staggerMs, attacker.x < defender.x ? -1 : 1);
      this.spawnImpactBurst(hitX, hitY, 44, 12, 0xfacc15, defenderApp.inkColor, timeMs, false);
      this.hitstopTimerSec = Math.max(this.hitstopTimerSec, 0.08);
      this.cameraController.addShake(4.5);
      return;
    }

    attacker.addCombatPoints(pointsForHit(attack.kind, attacker.comboCount, result.blocked));

    if (result.blocked) {
      defender.addCombatPoints(pointsForSuccessfulBlock());
      const burstColor = result.autoBlocked ? 0x0f766e : 0x334155;
      this.spawnImpactBurst(hitX, hitY, 26, 7, burstColor, defenderApp.inkColor, timeMs, true);
      this.cameraController.addShake(result.autoBlocked ? 2.8 : 2.2);
      return;
    }

    if (result.landed) {
      defender.addCombatPoints(-penaltyForDamage(result.damageDealt));

      const isHeavy =
        attack.damage >= 10 ||
        attack.kind === 'uppercut' ||
        attack.kind === 'hook' ||
        attack.kind === 'low_sweep' ||
        attack.kind === 'high_kick' ||
        attack.kind === 'higher_kick' ||
        attack.kind === 'air_kick' ||
        attack.kind === 'slide_attack' ||
        attack.kind === 'special_rush' ||
        attack.kind === 'cyber_shot';

      const label = this.pickCalloutText(attack);
      const penCssColor = this.hexToCss(attackerApp.accentColor);

      this.spawnImpactBurst(
        hitX,
        hitY,
        attack.kind === 'special_rush' ? 46 : isHeavy ? 38 : 26,
        attack.kind === 'special_rush' ? 11 : isHeavy ? 9 : 7,
        attackerApp.accentColor,
        attackerApp.inkColor,
        timeMs,
        false,
      );
      this.spawnCallout(hitX, hitY - 20, label, penCssColor, isHeavy);

      let hitstop = isHeavy ? 0.052 : 0.022;
      let shake = isHeavy ? (attack.damage >= 13 ? 8.2 : 5.8) : 3.0;

      if (result.stunned) {
        this.spawnCallout(hitX, hitY - 46, 'STUNNED! ★', '#d97706', true);
        hitstop = Math.max(hitstop, 0.095);
        shake = Math.max(shake, 9.6);
      } else if (result.hobbleApplied === 'limp') {
        this.spawnCallout(hitX, hitY - 44, 'LEG HOBBLED!', '#b45309', false);
      } else if (result.hobbleApplied === 'arm_hurt') {
        this.spawnCallout(hitX, hitY - 44, 'ARM DISABLED!', '#b45309', false);
      } else if (result.hobbleApplied === 'slow_react') {
        this.spawnCallout(hitX, hitY - 44, 'BLAST DAZED!', '#b45309', false);
      }

      this.hitstopTimerSec = Math.max(this.hitstopTimerSec, hitstop);
      this.cameraController.addShake(shake);
    }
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
    timeMs: number,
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
      seed: Math.floor(timeMs * 0.13) + this.bursts.length * 37 + this.calloutSalt * 17,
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
    const label = this.getRoundLabel(this.roundNumber);
    if (this.p1RoundsWon === 0 && this.p2RoundsWon === 0 && this.roundNumber === 1) {
      return label;
    }
    return `${label} (${this.p1RoundsWon}-${this.p2RoundsWon})`;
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
    if (this.p1 && this.p2 && this.cameraController) {
      this.cameraController.snapToFighters(this.p1, this.p2);
    }
  }

  private cleanup(): void {
    this.scale.off(Phaser.Scale.Events.RESIZE, this.handleResize, this);
    this.clearEffects();
    if (this.inputController) {
      this.inputController.destroy();
    }
    if (this.p1) {
      this.p1.destroy();
    }
    if (this.p2) {
      this.p2.destroy();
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
