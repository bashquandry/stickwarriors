import { neutralInput } from '../sim/input';
import type { InputState } from '../types';
import { packInput, unpackInput, type PackedInput } from './inputCodec';
import type { Side } from './relayProtocol';

export interface LockstepOptions {
  side: Side;
  /** Steps between pressing a control and it acting, which hides the time messages take. */
  delaySteps: number;
  sendInput: (input: PackedInput) => void;
  sendChecksum: (step: number, checksum: number) => void;
  /** The two games no longer agree on the fight. */
  onMismatch: () => void;
}

/**
 * Keeps two games in step. Each game runs the whole fight itself, and only controls are sent.
 * A step runs once both players' controls for it are known, so a late message pauses the fight
 * for a moment rather than letting the two games differ.
 */
export class LockstepSession {
  public readonly side: Side;
  private readonly options: LockstepOptions;
  private readonly own: PackedInput[] = [];
  private readonly rival: PackedInput[] = [];
  private readonly ownChecksums = new Map<number, number>();
  private readonly rivalChecksums = new Map<number, number>();

  public constructor(options: LockstepOptions) {
    this.options = options;
    this.side = options.side;
    const nothing = packInput(neutralInput());
    for (let i = 0; i < options.delaySteps; i++) {
      this.own.push(nothing);
      this.rival.push(nothing);
    }
  }

  /** Whether the other player's controls for the next step have arrived. */
  public get canAdvance(): boolean {
    return this.rival.length > 0;
  }

  /** Sends this player's newest controls, and returns both players' controls for the next step. */
  public advance(newest: InputState): [InputState, InputState] {
    const packed = packInput(newest);
    this.options.sendInput(packed);
    this.own.push(packed);
    const own = this.own.shift();
    const rival = this.rival.shift();
    if (!own || !rival) {
      throw new Error('The other player has not sent controls for this step');
    }
    // Both games unpack both inputs, so rounding is the same on each side
    const ownInput = unpackInput(own);
    const rivalInput = unpackInput(rival);
    return this.side === 0 ? [ownInput, rivalInput] : [rivalInput, ownInput];
  }

  /** Messages arrive in the order they were sent, so controls need no step number. */
  public receiveInput(input: PackedInput): void {
    this.rival.push(input);
  }

  /** Compares the fight with the other game's at the same step. */
  public shareChecksum(step: number, checksum: number): void {
    this.options.sendChecksum(step, checksum);
    this.ownChecksums.set(step, checksum);
    this.compare(step);
  }

  public receiveChecksum(step: number, checksum: number): void {
    this.rivalChecksums.set(step, checksum);
    this.compare(step);
  }

  private compare(step: number): void {
    const own = this.ownChecksums.get(step);
    const rival = this.rivalChecksums.get(step);
    if (own === undefined || rival === undefined) {
      return;
    }
    this.ownChecksums.delete(step);
    this.rivalChecksums.delete(step);
    if (own !== rival) {
      this.options.onMismatch();
    }
  }
}
