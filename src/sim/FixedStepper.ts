export const STEPS_PER_SEC = 60;
export const STEP_SEC = 1 / STEPS_PER_SEC;

/** A long stall, such as a hidden tab, slows the fight down instead of skipping ahead. */
const MAX_FRAME_SEC = 0.05;
/** Frames this close to one step count as exactly one, so 60 Hz screens never stutter. */
const SNAP_SEC = STEP_SEC * 0.05;
/** How many steps a fight can fall behind and still catch up afterwards. */
const MAX_POSTPONED = 6;
/** Falling behind this many times gives up a step for good, which leaves more slack. */
const POSTPONES_PER_LOST_STEP = 30;

/**
 * Turns uneven screen frames into equal simulation steps. The simulation runs until it reaches
 * the time on screen or passes it by less than one step, so a press is never held back a frame.
 */
export class FixedStepper {
  /** How far the simulation is ahead of the screen. */
  private aheadSec = 0;
  private postponed = 0;
  private postponeCount = 0;

  /** Returns how many steps to run for a screen frame. */
  public advance(frameSec: number): number {
    let sec = Math.min(Math.max(0, frameSec), MAX_FRAME_SEC);
    if (Math.abs(sec - STEP_SEC) < SNAP_SEC) {
      sec = STEP_SEC;
    }
    this.aheadSec -= sec;
    const steps = Math.max(0, Math.ceil(-this.aheadSec / STEP_SEC - 1e-6));
    this.aheadSec = Math.max(0, this.aheadSec + steps * STEP_SEC);
    const due = steps + this.postponed;
    this.postponed = 0;
    return due;
  }

  /**
   * Puts back steps that were due but couldn't run yet, such as when another player's controls
   * are late. They become due again on the next frame. If it keeps happening, this device's clock
   * is ahead of the other's, so it slowly lets steps go until there is time to spare.
   */
  public postpone(steps: number): void {
    this.postponed = Math.min(MAX_POSTPONED, steps);
    this.postponeCount += 1;
    if (this.postponeCount >= POSTPONES_PER_LOST_STEP) {
      this.postponeCount = 0;
      this.postponed -= 1;
    }
  }

  /** Where the screen is between the previous step (0) and the latest one (1). */
  public get blend(): number {
    return 1 - this.aheadSec / STEP_SEC;
  }
}
