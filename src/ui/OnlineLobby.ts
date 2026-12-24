import { MatchConnection, type EndReason } from '../net/MatchConnection';
import { isInstalledApp } from '../installedApp';
import { CODE_LENGTH, type RelayRequest } from '../net/relayProtocol';
import { relayUrl } from '../net/relayUrl';
import { PlayerProfile } from '../progression/PlayerProfile';
import type { OnlineResult, OnlineSceneData } from '../scenes/OnlineScene';

type Panel = 'choose' | 'connecting' | 'code' | 'result';

const END_NOTES: Record<EndReason, string> = {
  unreachable: "Can't reach the match server. Check your connection and try again.",
  no_match: 'No match has that code. Check it with your friend and try again.',
  busy: 'Too many matches are waiting right now. Try again in a minute.',
  expired: 'Nobody joined, so the code ran out. Create a new match to get another.',
  version: 'Your games are different versions. Reload both and try again.',
  left: 'Your opponent left the match.',
  lost: 'The connection was lost, so the match ended.',
  mismatch: 'The two games stopped matching, so the match ended.',
};

export interface LobbyCallbacks {
  onStart: (data: OnlineSceneData) => void;
  /** The player went back to offline play after a match. */
  onLeave: () => void;
}

/** The online page: make or join a match by code, then the result and a rematch. */
export class OnlineLobby {
  private readonly callbacks: LobbyCallbacks;
  private readonly menuCard = element('mode-card-online');
  private readonly modal = element('online-modal');
  private readonly title = element('online-title');
  private readonly note = element('online-note');
  private readonly codeText = element('online-code');
  private readonly codeInput = element<HTMLInputElement>('online-code-input');
  private readonly scoreText = element('online-score');
  private readonly rematchButton = element<HTMLButtonElement>('btn-online-rematch');
  private readonly closeButton = element('btn-online-close');
  private readonly relay = relayUrl(window.location.href, {
    hosted: import.meta.env.VITE_RELAY_URL,
    isInstalledApp,
  });
  private connection: MatchConnection | null = null;
  private isInMatch = false;

  public constructor(callbacks: LobbyCallbacks) {
    this.callbacks = callbacks;
    this.codeInput.maxLength = CODE_LENGTH;
    element('btn-mode-online').addEventListener('click', () => this.open());
    element('btn-online-host').addEventListener('click', () => this.connect({ t: 'host' }));
    element('online-join-form').addEventListener('submit', (e) => {
      e.preventDefault();
      this.join();
    });
    this.rematchButton.addEventListener('click', () => this.askForRematch());
    this.closeButton.addEventListener('click', () => this.leave());
    element('btn-bottom-menu').addEventListener('click', () => this.offerIfReachable());
    this.offerIfReachable();
  }

  /** Shows the menu card if a relay answers. A site with only the files has none. */
  private offerIfReachable(): void {
    if (!this.menuCard.hidden || this.relay === null) {
      return;
    }
    const probe = new WebSocket(this.relay);
    probe.addEventListener('open', () => {
      this.menuCard.hidden = false;
      probe.close();
    });
  }

  public open(): void {
    this.isInMatch = false;
    this.showPanel('choose', 'PLAY A FRIEND');
    this.modal.hidden = false;
  }

  private join(): void {
    const code = this.codeInput.value.trim().toUpperCase();
    if (code.length !== CODE_LENGTH) {
      this.note.textContent = `Codes have ${CODE_LENGTH} letters.`;
      return;
    }
    this.connect({ t: 'join', code });
  }

  private connect(request: RelayRequest): void {
    if (this.relay === null) {
      return;
    }
    this.showPanel('connecting', 'CONNECTING…');
    this.connection?.close();
    const { appearance, combatPath } = PlayerProfile.load();
    const connection = new MatchConnection(this.relay, request, { appearance, combatPath }, {
      onCode: (code) => {
        this.codeText.textContent = code;
        this.showPanel('code', 'WAITING FOR YOUR FRIEND');
      },
      onStart: (setup) => {
        this.isInMatch = true;
        this.codeInput.value = '';
        this.codeInput.blur();
        this.modal.hidden = true;
        this.callbacks.onStart({
          connection,
          setup,
          onFinish: (result) => this.showResult(result),
        });
      },
      onRivalWantsRematch: () => {
        this.note.textContent = 'Your opponent wants a rematch!';
      },
      onEnd: (reason) => this.showEnd(reason),
    });
    this.connection = connection;
  }

  private showResult({ hasWon, ownRounds, rivalRounds }: OnlineResult): void {
    this.showPanel('result', hasWon ? 'YOU WIN!' : 'YOU LOSE');
    this.scoreText.textContent = `${ownRounds} – ${rivalRounds}`;
    this.rematchButton.disabled = false;
    this.modal.hidden = false;
  }

  private showEnd(reason: EndReason): void {
    if (!this.isInMatch) {
      this.showPanel('choose', 'PLAY A FRIEND');
    } else if (this.modal.hidden) {
      this.showPanel('result', 'MATCH ENDED');
      this.scoreText.textContent = '';
      this.modal.hidden = false;
    }
    this.rematchButton.disabled = true;
    this.note.textContent = END_NOTES[reason];
  }

  private askForRematch(): void {
    this.rematchButton.disabled = true;
    this.note.textContent = 'Waiting for your opponent…';
    this.connection?.requestRematch();
  }

  private leave(): void {
    this.connection?.close();
    this.connection = null;
    this.modal.hidden = true;
    if (this.isInMatch) {
      this.isInMatch = false;
      this.callbacks.onLeave();
    }
  }

  private showPanel(panel: Panel, title: string): void {
    this.title.textContent = title;
    this.note.textContent = '';
    this.closeButton.textContent = panel === 'result' ? 'Back to Arena' : 'Cancel';
    for (const section of this.modal.querySelectorAll<HTMLElement>('[data-online-panel]')) {
      section.hidden = section.dataset.onlinePanel !== panel;
    }
  }
}

function element<T extends HTMLElement = HTMLElement>(id: string): T {
  const found = document.getElementById(id);
  if (!found) {
    throw new Error(`The page has no #${id}`);
  }
  return found as T;
}
