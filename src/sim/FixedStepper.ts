export const STEPS_PER_SEC = 60;
export const STEP_SEC = 1 / STEPS_PER_SEC;

/** A long stall, such as a hidden tab, slows the fight down instead of skipping ahead. */
const MAX_FRAME_SEC = 0.05;
/** Frames this close to one step count as exactly one, so 60 Hz screens never stutter. */
const SNAP_SEC = STEP_SEC * 0.05;

/**
 * Turns uneven screen frames into equal simulation steps. The simulation runs until it reaches
 * the time on screen or passes it by less than one step, so a press is never held back a frame.
 */
export class FixedStepper {
  /** How far the simulation is ahead of the screen. */
  private aheadSec = 0;

  /** Returns how many steps to run for a screen frame. */
  public advance(frameSec: number): number {
    let sec = Math.min(Math.max(0, frameSec), MAX_FRAME_SEC);
    if (Math.abs(sec - STEP_SEC) < SNAP_SEC) {
      sec = STEP_SEC;
    }
    this.aheadSec -= sec;
    const steps = Math.max(0, Math.ceil(-this.aheadSec / STEP_SEC - 1e-6));
    this.aheadSec = Math.max(0, this.aheadSec + steps * STEP_SEC);
    return steps;
  }

  /** Where the screen is between the previous step (0) and the latest one (1). */
  public get blend(): number {
    return 1 - this.aheadSec / STEP_SEC;
  }
}
