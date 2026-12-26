import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { attachRelay } from '../../server/relay';
import { SparringAI } from '../ai/SparringAI';
import { defaultAppearance } from '../data/gameDesign';
import { STEP_SEC } from '../sim/FixedStepper';
import { neutralInput } from '../sim/input';
import { seededRandom } from '../sim/random';
import { press, STAGE } from '../sim/testHelpers';
import type { InputState } from '../types';
import { isPackedInput, packInput, unpackInput } from './inputCodec';
import { LockstepSession } from './LockstepSession';
import {
  delayForPings,
  MatchConnection,
  type EndReason,
  type OnlineSetup,
  type PlayerCard,
} from './MatchConnection';
import { OnlineMatch } from './OnlineMatch';
import type { RelayRequest } from './relayProtocol';

let server: Server;
let url = '';

beforeAll(async () => {
  server = createServer();
  attachRelay(server);
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  url = `ws://127.0.0.1:${(server.address() as AddressInfo).port}/match`;
});

afterAll(() => {
  server.close();
});

class Player {
  public code = '';
  public starts: OnlineSetup[] = [];
  public ended: EndReason | null = null;
  public readonly connection: MatchConnection;

  public constructor(request: RelayRequest, card: Partial<PlayerCard> = {}) {
    const own: PlayerCard = { appearance: defaultAppearance(), style: 'street', ...card };
    this.connection = new MatchConnection(url, request, own, {
      onCode: (code) => (this.code = code),
      onStart: (setup) => this.starts.push(setup),
      onRivalWantsRematch: () => {},
      onEnd: (reason) => (this.ended = reason),
    });
  }
}

async function pair(guestCard?: Partial<PlayerCard>): Promise<[Player, Player]> {
  const host = new Player({ t: 'host' });
  await vi.waitFor(() => expect(host.code).toMatch(/^[A-Z]{4}$/));
  const guest = new Player({ t: 'join', code: host.code.toLowerCase() }, guestCard);
  await vi.waitFor(() => expect([host.starts.length, guest.starts.length]).toEqual([1, 1]));
  return [host, guest];
}

/** One device: its own copy of the fight, with an AI in place of the player's hands. */
class Device {
  public readonly online: OnlineMatch;
  private readonly setup: OnlineSetup;
  private readonly mind: SparringAI;

  public constructor(setup: OnlineSetup) {
    const { side, seed, own, rival } = setup;
    this.setup = setup;
    this.online = new OnlineMatch(STAGE, {
      seed,
      styles: side === 0 ? [own.style, rival.style] : [rival.style, own.style],
    });
    this.mind = new SparringAI('ai_brawler', seededRandom(side + 5));
  }

  public run(maxSteps: number): void {
    const { online, setup } = this;
    for (let i = 0; i < maxSteps && !online.isOver && setup.session.canAdvance; i++) {
      const self = online.fighters[setup.side];
      const rival = online.fighters[setup.side === 0 ? 1 : 0];
      const input = online.match.acceptsInput
        ? this.mind.computeInput(STEP_SEC, self, rival)
        : neutralInput();
      online.step(setup.session.advance(input));
      online.sim.takeEvents();
      setup.session.shareChecksum(online.steps, online.checksum());
    }
  }
}

describe('an online match', () => {
  it('pairs by code and plays a best of three in step, then a rematch', async () => {
    const [host, guest] = await pair({ style: 'taekwondo' });
    expect(host.starts[0].rival.style).toBe('taekwondo');

    const play = async (round: number): Promise<void> => {
      const a = new Device(host.starts[round]);
      const b = new Device(guest.starts[round]);
      while (!a.online.isOver || !b.online.isOver) {
        // Uneven speeds, like two different phones
        a.run(3);
        b.run(1);
        await new Promise((done) => setImmediate(done));
        expect([host.ended, guest.ended]).toEqual([null, null]);
      }
      expect(a.online.steps).toBe(b.online.steps);
      expect(a.online.checksum()).toBe(b.online.checksum());
      const wins = [1, 2].map((team) => a.online.match.roundsWon(team));
      expect(Math.max(...wins)).toBe(2);
    };
    await play(0);

    host.connection.requestRematch();
    guest.connection.requestRematch();
    await vi.waitFor(() => expect([host.starts.length, guest.starts.length]).toEqual([2, 2]));
    // Compares seeds, not results: these players are scripted, so two seeds can end the same way
    expect(host.starts[1].seed).not.toBe(host.starts[0].seed);
    expect(guest.starts[1].seed).toBe(host.starts[1].seed);
    await play(1);

    host.connection.close();
    await vi.waitFor(() => expect(guest.ended).toBe('left'));
  }, 30_000);

  it('turns away a wrong code, and a code already used', async () => {
    const lost = new Player({ t: 'join', code: 'ZZZZ' });
    await vi.waitFor(() => expect(lost.ended).toBe('no_match'));
    const [host, guest] = await pair();
    const third = new Player({ t: 'join', code: host.code });
    await vi.waitFor(() => expect(third.ended).toBe('no_match'));
    expect([host.ended, guest.ended]).toEqual([null, null]);
    host.connection.close();
  });

  it('ends for both players when their fights differ', async () => {
    const [host, guest] = await pair();
    host.starts[0].session.shareChecksum(1, 10);
    guest.starts[0].session.shareChecksum(1, 11);
    await vi.waitFor(() => expect([host.ended, guest.ended]).not.toContain(null));
    expect([host.ended, guest.ended]).toContain('mismatch');
  });

  it('says so when the server cannot be reached', async () => {
    const good = url;
    url = 'ws://127.0.0.1:1/match';
    const player = new Player({ t: 'host' });
    url = good;
    await vi.waitFor(() => expect(player.ended).toBe('unreachable'));
  });
});

describe('LockstepSession', () => {
  it('waits for the other player, and gives both games the same controls', () => {
    const options = { delaySteps: 2, sendChecksum: () => {}, onMismatch: () => {} };
    const sentByA: (readonly number[])[] = [];
    const a = new LockstepSession({ ...options, side: 0, sendInput: (i) => sentByA.push(i) });
    const b = new LockstepSession({ ...options, side: 1, sendInput: (i) => a.receiveInput(i) });
    const punch = press({ punchJustPressed: true });

    a.advance(punch);
    a.advance(neutralInput());
    expect(a.canAdvance).toBe(false);

    b.advance(neutralInput());
    expect(a.canAdvance).toBe(true);
    sentByA.forEach((input) => b.receiveInput(input));
    b.advance(neutralInput());
    const seenByA = a.advance(neutralInput());
    expect(seenByA[0].punchJustPressed).toBe(true);
    expect(b.advance(neutralInput())).toEqual(seenByA);
  });

  it('picks a longer delay for a slower connection, within limits', () => {
    expect(delayForPings([1, 1, 2, 1])).toBe(2);
    expect(delayForPings([80, 85, 90, 300])).toBe(4);
    expect(delayForPings([900, 900, 900])).toBe(12);
  });
});

describe('packed controls', () => {
  it('survive the trip', () => {
    const input: InputState = {
      moveX: -0.75,
      aimY: 0.5,
      jumpJustPressed: true,
      crouchHeld: false,
      punchJustPressed: false,
      kickJustPressed: true,
      dodgeJustPressed: false,
      specialJustPressed: true,
      blockHeld: true,
      downDiagonalJustPressed: true,
      rightStickAttack: 'stomp',
      grappleTaps: 3,
      grappleHold: 'after_tap',
      grappleRoll: -1,
    };
    const packed = JSON.parse(JSON.stringify(packInput(input))) as unknown;
    expect(isPackedInput(packed)).toBe(true);
    expect(unpackInput(packed as number[])).toEqual(input);
  });

  it('are refused when impossible', () => {
    const fine = packInput(neutralInput());
    expect(isPackedInput(fine)).toBe(true);
    for (const bad of [null, [], [...fine, 0], fine.with(1, 500), fine.with(4, 0.5), fine.with(0, -1)]) {
      expect(isPackedInput(bad)).toBe(false);
    }
  });
});
