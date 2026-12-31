import type { AttackBox, ItemKind, ItemSpawn, StageConfig } from '../types';

export const BENCH_X = -460;
export const BENCH_WIDTH = 170;
export const BENCH_HEIGHT = 58;

export const CRATE_X = 460;
export const CRATE_WIDTH = 74;
export const CRATE_HEIGHT = 74;
export const CRATE_MAX_HP = 30;
const CRATE_HIT_COOLDOWN_MS = 180;

const CRATE_DROP_CYCLE: ReadonlyArray<ItemKind> = ['special_charge', 'speed_boost'];

export interface CrateHit {
  x: number;
  y: number;
  pushDir: 1 | -1;
  /** The item left behind when this hit broke the crate. */
  drop: ItemSpawn | null;
}

/** Rules for the pass-through bench and the solid crate that breaks and drops an item. */
export class Obstacles {
  public crateHp = CRATE_MAX_HP;
  public lastCrateHitMs = -1000;

  /** True on a stage with no bench or crate. */
  public readonly isBare: boolean;

  private readonly groundY: number;
  private dropCycleIndex = 0;

  public constructor(config: StageConfig, isBare = false) {
    this.isBare = isBare;
    this.groundY = config.groundY;
  }

  /**
   * Returns top surface Y of the bench or alive crate when a fighter horizontally overlaps
   * [obsLeft - halfWidth * 0.6, obsRight + halfWidth * 0.6] and lands onto or stands on topY.
   * Returns null when no platform supports the fighter so walking off an edge drops naturally.
   */
  public getSupportY(
    x: number,
    halfWidth: number,
    prevFeetY: number,
    feetY: number,
  ): number | null {
    if (this.isBare) {
      return null;
    }
    const margin = halfWidth * 0.6;
    let bestTopY: number | null = null;

    // 1. Pass-through schoolyard bench platform
    const benchLeft = BENCH_X - BENCH_WIDTH * 0.5;
    const benchRight = BENCH_X + BENCH_WIDTH * 0.5;
    const benchTopY = this.groundY - BENCH_HEIGHT;

    if (
      x >= benchLeft - margin &&
      x <= benchRight + margin &&
      prevFeetY <= benchTopY + 14 &&
      feetY >= benchTopY - 4
    ) {
      bestTopY = benchTopY;
    }

    // 2. Solid reinforced crate top surface (only while crate is alive)
    if (this.crateHp > 0) {
      const crateLeft = CRATE_X - CRATE_WIDTH * 0.5;
      const crateRight = CRATE_X + CRATE_WIDTH * 0.5;
      const crateTopY = this.groundY - CRATE_HEIGHT;

      if (
        x >= crateLeft - margin &&
        x <= crateRight + margin &&
        prevFeetY <= crateTopY + 14 &&
        feetY >= crateTopY - 4
      ) {
        bestTopY = bestTopY === null ? crateTopY : Math.min(bestTopY, crateTopY);
      }
    }

    return bestTopY;
  }

  /**
   * Prevents horizontal movement through the alive crate when feetY > crateTopY + 8.
   * Never blocks the pass-through schoolyard bench!
   */
  public clampHorizontal(
    prevX: number,
    nextX: number,
    feetY: number,
    halfWidth: number,
  ): number {
    if (this.isBare || this.crateHp <= 0) {
      return nextX;
    }

    const crateTopY = this.groundY - CRATE_HEIGHT;
    if (feetY <= crateTopY + 8) {
      return nextX;
    }

    const crateLeft = CRATE_X - CRATE_WIDTH * 0.5;
    const crateRight = CRATE_X + CRATE_WIDTH * 0.5;
    const minBlockedX = crateLeft - halfWidth;
    const maxBlockedX = crateRight + halfWidth;

    if (prevX < CRATE_X) {
      return nextX > minBlockedX ? minBlockedX : nextX;
    }
    return nextX < maxBlockedX ? maxBlockedX : nextX;
  }

  /** Applies a strike to the crate, with a cooldown so one swing can't hit it on every step. */
  public hitTest(box: AttackBox, timeMs: number): CrateHit | null {
    if (this.isBare || this.crateHp <= 0) {
      return null;
    }

    const crateLeft = CRATE_X - CRATE_WIDTH * 0.5;
    const crateRight = CRATE_X + CRATE_WIDTH * 0.5;
    const crateTopY = this.groundY - CRATE_HEIGHT;
    const overlapLeft = Math.max(box.x, crateLeft);
    const overlapRight = Math.min(box.x + box.width, crateRight);
    const overlapTop = Math.max(box.y, crateTopY);
    const overlapBottom = Math.min(box.y + box.height, this.groundY);
    if (overlapLeft >= overlapRight || overlapTop >= overlapBottom) {
      return null;
    }
    if (this.lastCrateHitMs >= 0 && timeMs - this.lastCrateHitMs < CRATE_HIT_COOLDOWN_MS) {
      return null;
    }

    this.lastCrateHitMs = timeMs;
    this.crateHp = Math.max(0, this.crateHp - Math.max(1, box.damage));

    let drop: ItemSpawn | null = null;
    if (this.crateHp <= 0) {
      const kind = CRATE_DROP_CYCLE[this.dropCycleIndex];
      this.dropCycleIndex = (this.dropCycleIndex + 1) % CRATE_DROP_CYCLE.length;
      drop = { x: CRATE_X, y: this.groundY - 36, kind };
    }
    return {
      x: (overlapLeft + overlapRight) * 0.5,
      y: (overlapTop + overlapBottom) * 0.5,
      pushDir: box.knockbackX >= 0 ? 1 : -1,
      drop,
    };
  }

  /** Repairs the crate. The order of drops carries on from where it was. */
  public reset(): void {
    this.crateHp = CRATE_MAX_HP;
    this.lastCrateHitMs = -1000;
  }
}
