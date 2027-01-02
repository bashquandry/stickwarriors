import type { AvatarAppearance, FightingStyle } from '../types';
import { readStyle } from '../data/styles';
import { readAppearance } from '../progression/PlayerProfile';
import { isPackedInput } from './inputCodec';
import { LockstepSession } from './LockstepSession';
import type { RelayRequest, Side } from './relayProtocol';

/**
 * Raise this whenever fights or messages change, so different versions refuse to play. The version
 * with Journey mode, on the `journey` branch, uses 1.
 */
const GAME_VERSION = 12;

const PING_COUNT = 8;
const STEP_MS = 1000 / 60;
const MIN_DELAY_STEPS = 2;
const MAX_DELAY_STEPS = 12;
/** Far past what anyone plays to, and still short enough to fit beside the gauge. */
const MAX_SHOWN_LEVEL = 9999;

/** What each player brings to a match. */
export interface PlayerCard {
  appearance: AvatarAppearance;
  style: FightingStyle;
  /** Only shown. It gives no advantage. */
  level: number;
}

export interface OnlineSetup {
  side: Side;
  seed: number;
  own: PlayerCard;
  rival: PlayerCard;
  session: LockstepSession;
}

export type EndReason =
  | 'unreachable'
  | 'no_match'
  | 'busy'
  | 'expired'
  | 'version'
  | 'left'
  | 'lost'
  | 'mismatch';

export interface ConnectionHandlers {
  onCode: (code: string) => void;
  onStart: (setup: OnlineSetup) => void;
  onRivalWantsRematch: () => void;
  /** Called at most once. Nothing else is called after it. */
  onEnd: (reason: EndReason) => void;
}

/** Messages from the relay and the other player. Fields are checked where they are used. */
type Incoming = { t?: unknown } & Record<string, unknown>;

/**
 * One player's side of an online match: finds the other player through the relay, agrees on how to
 * start, then carries controls for the current LockstepSession.
 */
export class MatchConnection {
  private readonly socket: WebSocket;
  private readonly own: PlayerCard;
  private readonly handlers: ConnectionHandlers;
  private hasCode = false;
  private side: Side | null = null;
  private rival: PlayerCard | null = null;
  private setup: OnlineSetup | null = null;
  private pings: number[] = [];
  private pingSentAt = 0;
  private wantsRematch = false;
  private rivalWantsRematch = false;
  private hasEnded = false;

  public constructor(
    url: string,
    request: RelayRequest,
    own: PlayerCard,
    handlers: ConnectionHandlers,
  ) {
    this.own = { appearance: { ...own.appearance }, style: own.style, level: own.level };
    this.handlers = handlers;
    this.socket = new WebSocket(url);
    this.socket.addEventListener('open', () => this.send(request));
    this.socket.addEventListener('message', ({ data }) => this.receive(String(data)));
    this.socket.addEventListener('close', () => this.end(this.closeReason));
  }

  private get closeReason(): EndReason {
    if (this.side !== null) {
      return 'lost';
    }
    return this.hasCode ? 'expired' : 'unreachable';
  }

  /** The match being played, or null before one starts. A rematch is a new one. */
  public get current(): OnlineSetup | null {
    return this.hasEnded ? null : this.setup;
  }

  public requestRematch(): void {
    if (!this.wantsRematch) {
      this.wantsRematch = true;
      this.send({ t: 'again' });
      this.startRematchIfAgreed();
    }
  }

  /** Leaves without calling onEnd. */
  public close(): void {
    this.hasEnded = true;
    this.socket.close();
  }

  public end(reason: EndReason): void {
    if (!this.hasEnded) {
      this.close();
      this.handlers.onEnd(reason);
    }
  }

  private send(message: object): void {
    if (this.socket.readyState === WebSocket.OPEN) {
      this.socket.send(JSON.stringify(message));
    }
  }

  private receive(text: string): void {
    const message = parse(text);
    if (this.hasEnded || !message) {
      return;
    }
    switch (message.t) {
      case 'code':
        this.hasCode = true;
        this.handlers.onCode(String(message.code));
        break;
      case 'refused':
        this.end(message.reason === 'busy' ? 'busy' : 'no_match');
        break;
      case 'left':
        this.end('left');
        break;
      case 'paired':
        this.side = message.side === 0 ? 0 : 1;
        this.send({ t: 'hello', version: GAME_VERSION, ...this.own });
        break;
      case 'hello':
        this.meetRival(message);
        break;
      case 'ping':
        this.send({ t: 'pong' });
        break;
      case 'pong':
        this.recordPing();
        break;
      case 'start':
        if (this.side === 1 && isSeed(message.seed) && isDelay(message.delaySteps)) {
          this.begin(message.seed, message.delaySteps);
        }
        break;
      case 'input':
        if (isPackedInput(message.input)) {
          this.setup?.session.receiveInput(message.input);
        }
        break;
      case 'check':
        if (typeof message.step === 'number' && typeof message.sum === 'number') {
          this.setup?.session.receiveChecksum(message.step, message.sum);
        }
        break;
      case 'again':
        this.rivalWantsRematch = true;
        this.handlers.onRivalWantsRematch();
        this.startRematchIfAgreed();
        break;
    }
  }

  private meetRival(message: Incoming): void {
    if (message.version !== GAME_VERSION) {
      this.end('version');
      return;
    }
    this.rival = {
      appearance: readAppearance(message.appearance),
      style: readStyle(message.style),
      level: isLevel(message.level) ? message.level : 1,
    };
    this.measureDelay();
  }

  /** Player 1's game times a few round trips, then picks the shared settings and starts. */
  private measureDelay(): void {
    if (this.side === 0) {
      this.pings = [];
      this.sendPing();
    }
  }

  private sendPing(): void {
    this.pingSentAt = performance.now();
    this.send({ t: 'ping' });
  }

  private recordPing(): void {
    if (this.side !== 0 || this.pings.length >= PING_COUNT) {
      return;
    }
    this.pings.push(performance.now() - this.pingSentAt);
    if (this.pings.length < PING_COUNT) {
      this.sendPing();
      return;
    }
    const delaySteps = delayForPings(this.pings);
    const seed = crypto.getRandomValues(new Uint32Array(1))[0];
    this.send({ t: 'start', seed, delaySteps });
    this.begin(seed, delaySteps);
  }

  private begin(seed: number, delaySteps: number): void {
    const { side, own, rival } = this;
    if (side === null || rival === null) {
      return;
    }
    this.wantsRematch = false;
    this.rivalWantsRematch = false;
    const session = new LockstepSession({
      side,
      delaySteps,
      sendInput: (input) => this.send({ t: 'input', input }),
      sendChecksum: (step, sum) => this.send({ t: 'check', step, sum }),
      onMismatch: () => this.end('mismatch'),
    });
    this.setup = { side, seed, own, rival, session };
    this.handlers.onStart(this.setup);
  }

  private startRematchIfAgreed(): void {
    if (this.wantsRematch && this.rivalWantsRematch) {
      this.measureDelay();
    }
  }
}

/** Long enough for nearly every message to arrive in time, without feeling slower than needed. */
export function delayForPings(roundTripsMs: readonly number[]): number {
  const sorted = roundTripsMs.toSorted((a, b) => a - b);
  // The slowest one is often a one-off
  const slow = sorted.at(-2) ?? sorted[0] ?? 0;
  const steps = Math.ceil(slow / 2 / STEP_MS) + 1;
  return Math.min(MAX_DELAY_STEPS, Math.max(MIN_DELAY_STEPS, steps));
}

function parse(text: string): Incoming | null {
  try {
    const value: unknown = JSON.parse(text);
    return typeof value === 'object' ? (value as Incoming | null) : null;
  } catch {
    return null;
  }
}

function isSeed(value: unknown): value is number {
  return Number.isInteger(value);
}

function isLevel(value: unknown): value is number {
  return Number.isInteger(value) && (value as number) >= 1 && (value as number) <= MAX_SHOWN_LEVEL;
}

function isDelay(value: unknown): value is number {
  return Number.isInteger(value) && (value as number) >= 1 && (value as number) <= MAX_DELAY_STEPS;
}
