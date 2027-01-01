import { SparringAI } from '../ai/SparringAI';
import { FIGHTS_PER_LEVEL, TRAINING_PARTNER, type FightPlan } from '../data/career';
import { placeOf, type PlaceId } from '../data/places';
import { BASE_MAX_HP } from '../data/gameDesign';
import type { PlaceBox } from '../input/InputController';
import type { LevelResult, OpponentBuild } from '../progression/Career';
import { ArenaMatch } from '../sim/ArenaMatch';
import type { Fighter } from '../sim/Fighter';
import type { FightEvent, FightSim } from '../sim/FightSim';
import { STEP_SEC } from '../sim/FixedStepper';
import type { AttackKind, AvatarAppearance, FightingStyle, GrappleMove, InputState, MoveLock } from '../types';
import { emptyTally, type FightTally } from '../ui/CareerPages';
import { drawTrainingPlace } from '../world/trainingPlaces';
import { RIVAL_TEAM, rivalAppearance } from './ArenaScene';
import { DuelScene } from './DuelScene';
import { createTrainingSim, trainingStyle, trainingTip } from './TrainingScene';

const START_X = 180;
/** How far apart several opponents start. */
const CROWD_GAP_PX = 85;
/** How often several opponents swap who attacks. */
const TURN_SEC = 0.8;
/** Pens that tell several opponents apart. */
const CROWD_INKS = [
  { inkColor: 0x7f1d1d, accentColor: 0xdc2626 },
  { inkColor: 0x7c2d12, accentColor: 0xc2410c },
  { inkColor: 0x3b0764, accentColor: 0x9333ea },
] as const;
const COUNT_WORDS = ['', 'One', 'Two', 'Three'] as const;

interface Rival {
  fighter: Fighter;
  ai: SparringAI;
}

/**
 * The levels: one fight or one training, with the pages that come before and after it. Every fight
 * starts the scene again, because each has its own place and number of opponents.
 */
export class CareerScene extends DuelScene {
  private rivals: Rival[] = [];
  private plan!: FightPlan;
  private isTraining = false;
  /** A page is due before this fight can start. */
  private isPageDue = false;
  /** Different moves the player has landed clean this round. */
  private readonly landed = new Set<AttackKind | GrappleMove>();
  private tally: FightTally = emptyTally();
  private turnTimerSec = 0;

  public constructor() {
    super('career');
  }

  private get career() {
    return this.profile.career;
  }

  protected get playerStyle(): FightingStyle {
    return this.isTraining ? trainingStyle(this.career.style) : this.career.style;
  }

  protected get placeId(): PlaceId {
    const { step, level, fight } = this.career;
    return step === 'training' ? 'court' : placeOf(level, fight);
  }

  protected get playerLocked(): ReadonlySet<MoveLock> {
    return this.career.lockedIn(this.playerStyle);
  }

  protected createSim(): FightSim {
    this.rivals = [];
    this.landed.clear();
    this.tally = emptyTally();
    this.turnTimerSec = 0;
    this.isTraining = this.career.step === 'training';
    this.plan = this.isTraining ? TRAINING_PARTNER : this.career.plan;
    if (!this.isTraining) {
      return super.createSim();
    }
    drawTrainingPlace(this, this.playerStyle, this.stageConfig.groundY);
    return createTrainingSim(this.stageConfig);
  }

  protected startMode(): void {
    const { plan } = this;
    const positions = [{ fighter: this.p1, x: -START_X, facing: 1 as 1 | -1 }];
    for (let i = 0; i < plan.opponents; i++) {
      const build = this.buildRival(i);
      const x = START_X + i * CROWD_GAP_PX;
      const fighter = this.sim.addFighter({
        id: `rival-${i}`,
        name: 'RIVAL',
        team: RIVAL_TEAM,
        startX: x,
        facing: -1,
        style: build.style,
        maxHp: Math.round(BASE_MAX_HP * plan.health),
      });
      const ai = new SparringAI('ai_brawler', Math.random, plan.skill);
      this.rivals.push({ fighter, ai });
      this.addView(fighter, this.rivalLook(i));
      positions.push({ fighter, x, facing: -1 });
    }
    this.p2 = this.rivals[0].fighter;
    this.match = new ArenaMatch(this.sim, positions, { playsEveryRound: this.isTraining });
    this.onRoundStart();

    if (this.career.isNew) {
      this.isPageDue = true;
      this.inputController.showWelcomeMenu();
    } else {
      this.openDuePage();
    }
  }

  private buildRival(index: number): OpponentBuild {
    const style = this.isTraining ? this.playerStyle : this.career.opponentStyle(index);
    return this.career.buildOpponent(this.plan, style);
  }

  private rivalLook(index: number): AvatarAppearance {
    return { ...rivalAppearance(this.isTraining ? 1 : this.career.fight - 1), ...CROWD_INKS[index] };
  }

  /** Opens the page the player has to answer before fighting, if there is one. */
  private openDuePage(): void {
    const { career, inputController } = this;
    this.isPageDue = true;
    switch (career.step) {
      case 'between':
        inputController.career.showBetween(career, this.tally, null, (choice) => this.goOn(choice));
        break;
      case 'pick_style':
        inputController.career.showStyles(career, (style) => {
          career.pickStyle(style);
          this.startNext();
        });
        break;
      case 'pick_level':
        inputController.career.showLevels(
          career,
          (level) => {
            career.startLevel(level);
            this.startNext();
          },
          () => inputController.showMenu(),
        );
        break;
      case 'fight':
      case 'training':
        this.isPageDue = false;
        this.introduce();
        break;
    }
    inputController.releaseControls();
  }

  private goOn(choice: 'training' | 'fight'): void {
    if (choice === 'training') {
      this.career.startTraining();
    } else {
      this.career.goToFight();
    }
    this.startNext();
  }

  private startNext(): void {
    this.profile.save();
    this.scene.restart();
  }

  private introduce(): void {
    const { plan } = this;
    if (this.isTraining) {
      this.inputController.showToast(trainingTip(this.playerStyle));
      return;
    }
    if (plan.opponents > 1) {
      this.inputController.showToast(`${COUNT_WORDS[plan.opponents]} at once!`);
    }
  }

  protected stepFight(playerInput: InputState): void {
    // The menu can be closed without answering, and then the question comes back
    if (this.isPageDue) {
      this.openDuePage();
      return;
    }
    const { match, p1 } = this;
    const inputs = new Map<string, InputState>([[p1.id, playerInput]]);
    if (match.acceptsInput) {
      this.shareTurns();
      for (const { fighter, ai } of this.standing) {
        inputs.set(fighter.id, ai.computeInput(STEP_SEC, fighter, p1));
      }
    }
    this.showStep(() => match.step(inputs));
    this.p2 = this.sim.nearestOpponent(p1) ?? this.p2;
  }

  private get standing(): Rival[] {
    return this.rivals.filter(({ fighter }) => fighter.hp > 0);
  }

  /** Lets only the closest opponent attack. The others keep their distance until their turn. */
  private shareTurns(): void {
    this.turnTimerSec -= STEP_SEC;
    const { standing } = this;
    if (this.turnTimerSec > 0 && standing.length > 1) {
      return;
    }
    this.turnTimerSec = TURN_SEC;
    const distance = ({ fighter }: Rival): number => Math.abs(fighter.x - this.p1.x);
    standing.sort((a, b) => distance(a) - distance(b)).forEach(({ ai }, i) => ai.setWaiting(i > 0));
  }

  protected showEvent(event: FightEvent): void {
    super.showEvent(event);
    if (event.type === 'strike' && event.attacker === this.p1 && !event.result.blocked && !event.attack.combo) {
      this.landed.add(event.attack.kind);
    } else if (event.type === 'grapple' && event.attacker === this.p1) {
      this.landed.add(event.move);
    }
  }

  /** Opponents keep up with what the player gained in the last round. */
  protected onRoundStart(): void {
    super.onRoundStart();
    this.landed.clear();
    this.applyProfile();
    this.rivals.forEach(({ fighter }, i) => {
      const build = this.buildRival(i);
      fighter.applySkillStats(build.stats);
      fighter.locked = build.locked;
      this.learned.set(fighter, build.learned);
    });
  }

  protected onRoundOver(): void {
    const { career, tally, inputController } = this;
    const points = career.score(this.landed, this.isTraining);
    career.points += points;
    tally.points += points;
    const goOn = (): void => {
      this.profile.save();
      if (this.match.isOver) {
        this.finish();
      } else {
        this.match.startNextRound();
        this.onRoundStart();
        this.pushHudSnapshot();
      }
    };
    this.profile.save();
    if (career.slotsToSpend === 0 || !career.hasRoom) {
      inputController.showToast(`+${points} ${points === 1 ? 'point' : 'points'}`);
      goOn();
      return;
    }
    inputController.showPoints({
      career,
      earned: points,
      moves: this.landed.size,
      onDone: (spending) => {
        const gains = career.spend(spending);
        for (const stat of Object.keys(spending.powers) as (keyof typeof spending.powers)[]) {
          tally.powers[stat] += spending.powers[stat];
        }
        tally.skill += spending.skill;
        tally.moves.push(...gains.moves);
        this.profile.save();
        if (gains.steps.length === 0 && gains.moves.length === 0) {
          goOn();
        } else {
          inputController.career.showGains(career, gains, goOn);
          inputController.releaseControls();
        }
      },
    });
  }

  /** Settles the fight or the training, and shows how it went. */
  private finish(): void {
    const { career, match, p1, tally } = this;
    this.isPageDue = true;
    let result: LevelResult | null = null;
    if (this.isTraining) {
      career.goToFight();
      tally.kind = 'training';
    } else {
      const hasWon = match.hasWonMatch(p1.team);
      tally.kind = hasWon ? 'won' : 'lost';
      tally.fight = career.fight;
      result = career.finishFight(hasWon);
    }
    this.profile.save();
    const { inputController } = this;
    inputController.career.showBetween(career, tally, result, (choice) =>
      result === null ? this.goOn(choice) : this.startNext(),
    );
    inputController.releaseControls();
  }

  protected get isFightCounted(): boolean {
    return !this.isTraining;
  }

  protected getMatchOverText(hasWon: boolean): string {
    return this.isTraining ? 'K.O.! — TRAINING DONE!' : hasWon ? 'K.O.! — YOU WIN THE FIGHT!' : 'K.O.! — FIGHT LOST';
  }

  protected get roundText(): string {
    const { career } = this;
    const where = this.isTraining ? 'training' : `fight ${career.fight} of ${FIGHTS_PER_LEVEL}`;
    return `Level ${career.level}, ${where}: ${super.roundText.toLowerCase()}`;
  }

  protected get place(): readonly PlaceBox[] {
    const { career } = this;
    return [
      { label: 'Level', value: career.level },
      this.isTraining ? { label: 'Training' } : { label: 'Fight', value: career.fight },
      ...super.place,
    ];
  }

  /** The first fight begins from the menu. After that, a fight can't be taken back by starting over. */
  protected restart(): void {
    if (this.career.isNew) {
      this.career.startLevel(1);
      this.profile.save();
      this.openDuePage();
    }
  }

  /** Lets go of opponents knocked out of a crowd. */
  protected get cameraSubjects(): readonly { readonly x: number; readonly y: number }[] {
    return [...this.views.values()].filter(({ fighter }) => fighter === this.p1 || fighter.hp > 0 || this.rivals.length === 1);
  }
}
