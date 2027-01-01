import { PLACE_PROPS, PROP_KINDS, type PropKind, type PropSpec } from '../data/places';
import type { AttackBox, ItemKind, ItemSpawn, StageConfig } from '../types';

const HIT_COOLDOWN_MS = 180;
const DROP_CYCLE: readonly ItemKind[] = ['special_charge', 'speed_boost'];

/** One thing on the stage that can be stood on, and perhaps broken. */
export interface Prop {
  readonly kind: PropKind;
  readonly x: number;
  readonly width: number;
  readonly height: number;
  readonly isSolid: boolean;
  readonly maxHp: number | null;
  readonly hasItem: boolean;
  /** Infinite for what never breaks. */
  hp: number;
  lastHitMs: number;
}

export interface PropHit {
  prop: Prop;
  x: number;
  y: number;
  pushDir: 1 | -1;
  isBroken: boolean;
  /** The item left behind when this hit broke it. */
  drop: ItemSpawn | null;
}

/** Rules for the things on a stage: what can be stood on, what blocks the way, and what breaks. */
export class Obstacles {
  public readonly props: readonly Prop[];
  private readonly groundY: number;
  private dropCycleIndex = 0;

  public constructor(config: StageConfig, props: readonly PropSpec[] = PLACE_PROPS.court) {
    this.groundY = config.groundY;
    this.props = props.map(({ kind, x, hasItem = false }) => {
      const { width, height, isSolid, hp } = PROP_KINDS[kind];
      return { kind, x, width, height, isSolid, maxHp: hp, hasItem, hp: hp ?? Infinity, lastHitMs: -1000 };
    });
  }

  /** Everything breakable added up, for checking that two games agree. */
  public get totalHp(): number {
    return this.props.reduce((sum, { maxHp, hp }) => (maxHp === null ? sum : sum + hp), 0);
  }

  /**
   * The top of the highest thing a fighter lands on or stands on, a little past its edges too.
   * Null when nothing holds the fighter up, so walking off an edge drops naturally.
   */
  public getSupportY(x: number, halfWidth: number, prevFeetY: number, feetY: number): number | null {
    const margin = halfWidth * 0.6;
    let best: number | null = null;
    for (const prop of this.props) {
      const topY = this.groundY - prop.height;
      if (
        prop.hp > 0 &&
        Math.abs(x - prop.x) <= prop.width * 0.5 + margin &&
        prevFeetY <= topY + 14 &&
        feetY >= topY - 4
      ) {
        best = best === null ? topY : Math.min(best, topY);
      }
    }
    return best;
  }

  /** Stops a fighter at the side of anything solid, unless their feet are above it. */
  public clampHorizontal(prevX: number, nextX: number, feetY: number, halfWidth: number): number {
    let x = nextX;
    for (const prop of this.props) {
      if (!prop.isSolid || prop.hp <= 0 || feetY <= this.groundY - prop.height + 8) {
        continue;
      }
      const reach = prop.width * 0.5 + halfWidth;
      x = prevX < prop.x ? Math.min(x, prop.x - reach) : Math.max(x, prop.x + reach);
    }
    return x;
  }

  /** Applies a strike to what it reaches, with a cooldown so one swing can't hit it on every step. */
  public hitTest(box: AttackBox, timeMs: number): PropHit | null {
    for (const prop of this.props) {
      if (prop.maxHp === null || prop.hp <= 0) {
        continue;
      }
      const left = Math.max(box.x, prop.x - prop.width * 0.5);
      const right = Math.min(box.x + box.width, prop.x + prop.width * 0.5);
      const top = Math.max(box.y, this.groundY - prop.height);
      const bottom = Math.min(box.y + box.height, this.groundY);
      if (left >= right || top >= bottom || (prop.lastHitMs >= 0 && timeMs - prop.lastHitMs < HIT_COOLDOWN_MS)) {
        continue;
      }
      const pushDir = box.knockbackX >= 0 ? 1 : -1;
      return this.damage(prop, Math.max(1, box.damage), (left + right) * 0.5, (top + bottom) * 0.5, pushDir, timeMs);
    }
    return null;
  }

  /** Breaks what a fighter is knocked or thrown into. Solid things stop them instead. */
  public crash(x: number, feetY: number, halfWidth: number, pushDir: 1 | -1, timeMs: number): PropHit | null {
    const prop = this.props.find(
      ({ isSolid, maxHp, hp, x: propX, width, height }) =>
        !isSolid &&
        maxHp !== null &&
        hp > 0 &&
        Math.abs(x - propX) < width * 0.5 + halfWidth * 0.5 &&
        feetY >= this.groundY - height - 4,
    );
    return prop ? this.damage(prop, prop.hp, prop.x, this.groundY - prop.height * 0.6, pushDir, timeMs) : null;
  }

  private damage(prop: Prop, amount: number, x: number, y: number, pushDir: 1 | -1, timeMs: number): PropHit {
    prop.lastHitMs = timeMs;
    prop.hp = Math.max(0, prop.hp - amount);
    const isBroken = prop.hp <= 0;
    let drop: ItemSpawn | null = null;
    if (isBroken && prop.hasItem) {
      drop = { x: prop.x, y: this.groundY - 36, kind: DROP_CYCLE[this.dropCycleIndex] };
      this.dropCycleIndex = (this.dropCycleIndex + 1) % DROP_CYCLE.length;
    }
    return { prop, x, y, pushDir, isBroken, drop };
  }

  /** Repairs everything. The order of drops carries on from where it was. */
  public reset(): void {
    for (const prop of this.props) {
      prop.hp = prop.maxHp ?? Infinity;
      prop.lastHitMs = -1000;
    }
  }
}
