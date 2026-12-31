import { GAMEPAD } from './stickConfig';
import type { StickPosition } from './gamepad';

export interface StickPush {
  /** Where the stick was pushed to, or null while it is resting or on its way. */
  at: StickPosition | null;
  /** A separate push from the one before, even in the same direction. */
  isNew: boolean;
}

const NO_PUSH: StickPush = { at: null, isNew: false };

/**
 * Tells one push of a controller's stick from the next, the way lifting a thumb does on the screen.
 * A full push counts at once. A lighter one counts when it stops going outward, because the angle
 * on the way out isn't yet the one meant. Letting the stick partly back and pushing again counts as
 * another push, as fast repeats rarely let it reach the middle.
 */
export class StickPushReader {
  private isOut = false;
  /** The furthest point of the push so far. */
  private peak = { x: 0, y: 0, distance: 0, atMs: 0 };
  /** The closest to the middle since the last push. */
  private trough = 0;
  private firedAngle = 0;

  /** @param isHeld The push is one that acts for as long as it lasts, so easing off keeps it. */
  public update({ x, y }: StickPosition, nowMs: number, isHeld = false): StickPush {
    const { lightMin, fullMin, letGo, repeatRise, settleMs, turnDeg, growth } = GAMEPAD.push;
    const distance = Math.hypot(x, y);

    if (this.isOut) {
      const angle = Math.atan2(y, x);
      const turned = Math.abs(Math.atan2(Math.sin(angle - this.firedAngle), Math.cos(angle - this.firedAngle)));
      if (distance >= fullMin && turned > (turnDeg * Math.PI) / 180) {
        // Snapped across the middle between two readings
        return this.fire(x, y);
      }
      this.peak.distance = Math.max(this.peak.distance, distance);
      if (distance >= (isHeld ? GAMEPAD.rightStick.centerMax : this.peak.distance - letGo)) {
        return { at: { x, y }, isNew: false };
      }
      this.isOut = false;
      this.trough = distance;
      this.peak.distance = 0;
      return NO_PUSH;
    }

    if (distance < this.trough) {
      this.trough = distance;
      this.peak.distance = 0;
    }
    if (distance >= fullMin && distance - this.trough >= repeatRise) {
      return this.fire(x, y);
    }
    if (distance > this.peak.distance + growth) {
      this.peak = { x, y, distance, atMs: nowMs };
    }
    const { peak } = this;
    const isLightPush = peak.distance >= lightMin && peak.distance - this.trough >= repeatRise;
    const hasStopped = nowMs - peak.atMs >= settleMs || distance < peak.distance - growth;
    return isLightPush && hasStopped ? this.fire(peak.x, peak.y) : NO_PUSH;
  }

  public reset(): void {
    this.isOut = false;
    this.trough = 0;
    this.peak.distance = 0;
  }

  private fire(x: number, y: number): StickPush {
    this.isOut = true;
    this.firedAngle = Math.atan2(y, x);
    this.peak = { x, y, distance: Math.hypot(x, y), atMs: 0 };
    return { at: { x, y }, isNew: true };
  }
}
