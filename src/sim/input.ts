import type { AimSpot, InputState, RightStickSector } from '../types';

export const SPOTS: Readonly<Record<RightStickSector, AimSpot>> = {
  uppercut: 'hit_high',
  hook: 'hit_high',
  elbow: 'hit_mid',
  straight_punch: 'hit_mid',
  body_shot: 'hit_low',
  low_punch: 'hit_low',
  high_kick: 'kick_high',
  higher_kick: 'kick_high',
  straight_kick: 'kick_mid',
  lower_kick: 'kick_mid',
  leg_kick: 'kick_low',
  low_sweep: 'kick_low',
  stomp: 'kick_low',
  low_kick: 'kick_low',
};

/** Which of the six simpler choices a press asks for, in a hold or in the air. */
export function aimSpotOf(input: InputState): AimSpot | null {
  if (input.rightStickAttack) {
    return SPOTS[input.rightStickAttack];
  }
  if (!input.punchJustPressed && !input.kickJustPressed) {
    return null;
  }
  const side = input.punchJustPressed ? 'hit' : 'kick';
  return `${side}_${input.aimY < -0.4 ? 'high' : input.aimY > 0.4 ? 'low' : 'mid'}`;
}

export function neutralInput(): InputState {
  return {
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
}

function hasPress(input: InputState): boolean {
  return (
    input.jumpJustPressed ||
    input.punchJustPressed ||
    input.kickJustPressed ||
    input.dodgeJustPressed ||
    input.specialJustPressed ||
    Boolean(input.rightStickAttack) ||
    Boolean(input.downDiagonalJustPressed) ||
    Boolean(input.grabJustPressed)
  );
}

/**
 * Carries input from screen frames to simulation steps. A screen frame can fall between two
 * steps, or cover several, and each press must still reach exactly one step.
 */
export class InputLatch {
  private pending: InputState = neutralInput();

  /** Adds the input read on one screen frame. */
  public push(input: InputState): void {
    const waiting = this.pending;
    if (!hasPress(waiting)) {
      this.pending = { ...input };
      return;
    }
    // A waiting press keeps the direction it was made with, unless a newer press replaces it
    const aim = hasPress(input) ? input : waiting;
    this.pending = {
      ...input,
      moveX: aim.moveX,
      aimY: aim.aimY,
      crouchHeld: aim.crouchHeld,
      jumpJustPressed: waiting.jumpJustPressed || input.jumpJustPressed,
      punchJustPressed: waiting.punchJustPressed || input.punchJustPressed,
      kickJustPressed: waiting.kickJustPressed || input.kickJustPressed,
      dodgeJustPressed: waiting.dodgeJustPressed || input.dodgeJustPressed,
      specialJustPressed: waiting.specialJustPressed || input.specialJustPressed,
      downDiagonalJustPressed: waiting.downDiagonalJustPressed || input.downDiagonalJustPressed,
      rightStickAttack: input.rightStickAttack ?? waiting.rightStickAttack,
      grabJustPressed: waiting.grabJustPressed || input.grabJustPressed,
    };
  }

  /** Returns the input for one step. Held controls stay held; presses are used up. */
  public take(): InputState {
    const input = this.pending;
    this.pending = {
      ...input,
      jumpJustPressed: false,
      punchJustPressed: false,
      kickJustPressed: false,
      dodgeJustPressed: false,
      specialJustPressed: false,
      downDiagonalJustPressed: false,
      rightStickAttack: null,
      grabJustPressed: false,
    };
    return input;
  }

  public clear(): void {
    this.pending = neutralInput();
  }
}
