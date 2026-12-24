import type { InputState } from '../types';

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
    Boolean(input.fireJustPressed) ||
    Boolean(input.swapWeaponJustPressed) ||
    Boolean(input.rightStickAttack) ||
    Boolean(input.downDiagonalJustPressed) ||
    (input.grappleTaps ?? 0) > 0 ||
    Boolean(input.grappleRoll)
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
      fireJustPressed: waiting.fireJustPressed || input.fireJustPressed,
      swapWeaponJustPressed: waiting.swapWeaponJustPressed || input.swapWeaponJustPressed,
      downDiagonalJustPressed: waiting.downDiagonalJustPressed || input.downDiagonalJustPressed,
      rightStickAttack: input.rightStickAttack ?? waiting.rightStickAttack,
      grappleTaps: (waiting.grappleTaps ?? 0) + (input.grappleTaps ?? 0),
      grappleHold: input.grappleHold ?? waiting.grappleHold,
      grappleRoll: input.grappleRoll ?? waiting.grappleRoll,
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
      fireJustPressed: false,
      swapWeaponJustPressed: false,
      downDiagonalJustPressed: false,
      rightStickAttack: null,
      grappleTaps: 0,
      grappleRoll: null,
    };
    return input;
  }

  public clear(): void {
    this.pending = neutralInput();
  }
}
