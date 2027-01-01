import type Phaser from 'phaser';
import { AVATAR_SWATCHES } from '../data/gameDesign';
import type { MatchConnection, OnlineSetup } from '../net/MatchConnection';
import { OnlineMatch } from '../net/OnlineMatch';
import type { Fighter } from '../sim/Fighter';
import type { FightSim } from '../sim/FightSim';
import type { AvatarAppearance, InputState } from '../types';
import { DuelScene } from './DuelScene';

const CHECK_EVERY_STEPS = 30;
const SHOW_WAITING_AFTER_SEC = 0.5;
const GIVE_UP_AFTER_SEC = 20;

export interface OnlineSceneData {
  connection: MatchConnection;
  setup: OnlineSetup;
  onFinish: (result: OnlineResult) => void;
}

export interface OnlineResult {
  hasWon: boolean;
  ownRounds: number;
  rivalRounds: number;
}

/** Online: a best of three against another player, with both games running the same fight. */
export class OnlineScene extends DuelScene {
  public online!: OnlineMatch;
  private connection!: MatchConnection;
  private setup!: OnlineSetup;
  private onFinish!: OnlineSceneData['onFinish'];
  private youLabel!: Phaser.GameObjects.Text;
  /** Time since the fight last moved on. */
  private waitingSec = 0;

  public constructor() {
    super('online');
  }

  public init({ connection, setup, onFinish }: OnlineSceneData): void {
    this.connection = connection;
    this.setup = setup;
    this.onFinish = onFinish;
    this.waitingSec = 0;
  }

  protected createSim(): FightSim {
    const { side, seed, own, rival } = this.setup;
    this.online = new OnlineMatch(this.stageConfig, {
      seed,
      styles: side === 0 ? [own.style, rival.style] : [rival.style, own.style],
    });
    this.match = this.online.match;
    return this.online.sim;
  }

  protected createPlayer(): Fighter {
    return this.online.fighters[this.setup.side];
  }

  protected startMode(): void {
    const { side, own, rival } = this.setup;
    this.p2 = this.online.fighters[side === 0 ? 1 : 0];
    this.views.get(this.p1)?.setAppearance(own.appearance);
    this.addView(this.p2, tellApart(rival.appearance, own.appearance));
    this.youLabel = this.add.text(0, 0, 'YOU', {
      fontFamily: '"Patrick Hand", cursive, sans-serif',
      fontSize: '26px',
      fontStyle: 'bold',
      color: this.hexToCss(own.appearance.accentColor),
      stroke: '#f6f2e7',
      strokeThickness: 4,
    });
    this.youLabel.setOrigin(0.5, 0).setDepth(28);
    this.onRoundStart();
  }

  public update(time: number, delta: number): void {
    super.update(time, delta);
    this.waitingSec += delta / 1000;
    if (this.isConnected && !this.online.isOver && this.waitingSec > GIVE_UP_AFTER_SEC) {
      this.connection.end('lost');
    }
  }

  protected get canStep(): boolean {
    return this.isConnected && !this.online.isOver && this.setup.session.canAdvance;
  }

  private get isConnected(): boolean {
    return this.connection.current === this.setup;
  }

  protected stepFight(playerInput: InputState): void {
    const { online } = this;
    const { session } = this.setup;
    this.waitingSec = 0;
    const inputs = session.advance(playerInput);
    this.showStep(() => online.step(inputs));
    if (online.steps % CHECK_EVERY_STEPS === 0) {
      session.shareChecksum(online.steps, online.checksum());
    }
  }

  /** Style levels stay out of the fight itself, so they come from what the players told each other. */
  protected rankOf(fighter: Fighter): string {
    const { own, rival } = this.setup;
    return `Level ${(fighter === this.p1 ? own : rival).level}`;
  }

  protected onRoundOver(): void {
    const { match, p1, p2 } = this;
    this.onFinish({
      hasWon: match.hasWonMatch(p1.team),
      ownRounds: match.roundsWon(p1.team),
      rivalRounds: match.roundsWon(p2.team),
    });
  }

  protected drawFight(dtSec: number, isPaused: boolean): void {
    super.drawFight(dtSec, isPaused);
    const view = this.views.get(this.p1);
    this.youLabel.setVisible(this.match.phase === 'countdown');
    if (view) {
      this.youLabel.setPosition(view.x, view.y + 6);
    }
  }

  protected get shownBanner(): string {
    const isStuck = this.isConnected && !this.online.isOver && this.waitingSec > SHOW_WAITING_AFTER_SEC;
    return isStuck ? 'WAITING FOR RIVAL…' : super.shownBanner;
  }

  /** The other player's game goes on, so opening the menu can't stop the fight. */
  protected get isPaused(): boolean {
    return false;
  }

  /** The other player's game was told about this fighter when the match began. */
  protected get canChangeFighter(): boolean {
    return false;
  }

  /** Specials found online stay in the match. */
  protected saveStoredSpecials(): void {}

  /** Rematches are agreed with the other player on the result page instead. */
  protected restart(): void {}

  protected cleanup(): void {
    super.cleanup();
    // After a rematch starts, the connection belongs to the next match
    if (this.isConnected) {
      this.connection.close();
    }
  }
}

/** Gives the rival another pen when both players chose the same one. Only this screen shows it. */
function tellApart(rival: AvatarAppearance, own: AvatarAppearance): AvatarAppearance {
  if (rival.inkColor !== own.inkColor) {
    return rival;
  }
  const pens = AVATAR_SWATCHES.filter(({ id }) => id === 'red_pen' || id === 'blue_pen');
  const pen = pens.find(({ inkColor }) => inkColor !== own.inkColor);
  return pen ? { ...rival, inkColor: pen.inkColor, accentColor: pen.accentColor } : rival;
}
