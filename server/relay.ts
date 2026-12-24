import { randomInt } from 'node:crypto';
import type { Server } from 'node:http';
import { WebSocket, WebSocketServer } from 'ws';
import {
  CODE_ALPHABET,
  CODE_LENGTH,
  RELAY_PATH,
  type RelayReply,
} from '../src/net/relayProtocol.ts';

const MAX_WAITING = 1000;
const MAX_WAIT_MS = 15 * 60 * 1000;
const MAX_MESSAGE_BYTES = 2048;
const HEARTBEAT_MS = 10_000;

/** The part of an HTTP server the relay needs. */
export type UpgradeSource = Pick<Server, 'on'>;

/**
 * Pairs two players by a short code, then passes messages between them without reading them.
 * It keeps everything in memory, so matches end when it restarts.
 */
export function attachRelay(server: UpgradeSource): WebSocketServer {
  const sockets = new WebSocketServer({ noServer: true, maxPayload: MAX_MESSAGE_BYTES });
  const waiting = new Map<string, WebSocket>();

  server.on('upgrade', (request, socket, head) => {
    if (request.url === RELAY_PATH) {
      sockets.handleUpgrade(request, socket, head, (player) => welcome(player));
    }
  });

  function welcome(player: WebSocket): void {
    keepAlive(player);
    player.on('error', () => player.terminate());
    player.once('message', (data) => {
      const request = parseRequest(String(data));
      if (request?.t === 'host') {
        host(player);
      } else if (request?.t === 'join') {
        join(player, String(request.code).toUpperCase());
      } else {
        player.close();
      }
    });
  }

  function host(player: WebSocket): void {
    if (waiting.size >= MAX_WAITING) {
      refuse(player, 'busy');
      return;
    }
    let code: string;
    do {
      code = makeCode();
    } while (waiting.has(code));
    waiting.set(code, player);

    const stopWaiting = (): void => {
      clearTimeout(expiry);
      if (waiting.get(code) === player) {
        waiting.delete(code);
      }
    };
    const expiry = setTimeout(() => player.close(), MAX_WAIT_MS);
    player.once('close', stopWaiting);
    player.once('paired', stopWaiting);
    send(player, { t: 'code', code });
  }

  function join(player: WebSocket, code: string): void {
    const rival = waiting.get(code);
    if (!rival || rival.readyState !== WebSocket.OPEN) {
      refuse(player, 'no_match');
      return;
    }
    rival.emit('paired');
    connect(rival, player);
    connect(player, rival);
    send(rival, { t: 'paired', side: 0 });
    send(player, { t: 'paired', side: 1 });
  }

  return sockets;
}

function connect(from: WebSocket, to: WebSocket): void {
  from.on('message', (data) => {
    if (to.readyState === WebSocket.OPEN) {
      to.send(String(data));
    }
  });
  from.on('close', () => {
    send(to, { t: 'left' });
    to.close();
  });
}

function send(player: WebSocket, reply: RelayReply): void {
  if (player.readyState === WebSocket.OPEN) {
    player.send(JSON.stringify(reply));
  }
}

function refuse(player: WebSocket, reason: 'no_match' | 'busy'): void {
  send(player, { t: 'refused', reason });
  player.close();
}

/** Notices players who vanished without closing, such as a phone that lost its signal. */
function keepAlive(player: WebSocket): void {
  let hasAnswered = true;
  player.on('pong', () => {
    hasAnswered = true;
  });
  const heartbeat = setInterval(() => {
    if (!hasAnswered) {
      player.terminate();
      return;
    }
    hasAnswered = false;
    player.ping();
  }, HEARTBEAT_MS);
  player.once('close', () => clearInterval(heartbeat));
}

function makeCode(): string {
  return Array.from({ length: CODE_LENGTH }, () => CODE_ALPHABET[randomInt(CODE_ALPHABET.length)]).join('');
}

function parseRequest(text: string): { t?: unknown; code?: unknown } | null {
  try {
    const value: unknown = JSON.parse(text);
    return typeof value === 'object' ? value : null;
  } catch {
    return null;
  }
}
