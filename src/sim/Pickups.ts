import type { HurtBox, ItemKind, ItemSpawn } from '../types';
import { sin } from './math';

export interface Pickup {
  id: number;
  baseX: number;
  baseY: number;
  bobY: number;
  kind: ItemKind;
  ageSec: number;
  phase: number;
}

const MAX_ACTIVE_PICKUPS = 12;
const PICKUP_HALF_W = 24;
const PICKUP_HALF_H = 26;

/** Items waiting on the stage. They bob up and down, and can be reached where they appear. */
export class Pickups {
  public active: Pickup[] = [];
  private nextId = 1;

  public spawn(spawn: ItemSpawn): void {
    if (this.active.length >= MAX_ACTIVE_PICKUPS) {
      this.active.shift();
    }
    const id = this.nextId++;
    this.active.push({
      id,
      baseX: spawn.x,
      baseY: spawn.y,
      bobY: spawn.y,
      kind: spawn.kind,
      ageSec: 0,
      phase: (id * 1.618) % (Math.PI * 2),
    });
  }

  public step(dtSec: number, timeMs: number): void {
    for (const pickup of this.active) {
      pickup.ageSec += dtSec;
      pickup.bobY = pickup.baseY + sin(timeMs * 0.0046 + pickup.phase) * 5.5;
    }
  }

  /** Removes and returns the first item touching a fighter. */
  public collect(hurt: HurtBox): Pickup | null {
    const index = this.active.findIndex(
      (pickup) =>
        hurt.x < pickup.baseX + PICKUP_HALF_W &&
        hurt.x + hurt.width > pickup.baseX - PICKUP_HALF_W &&
        hurt.y < pickup.bobY + PICKUP_HALF_H &&
        hurt.y + hurt.height > pickup.bobY - PICKUP_HALF_H,
    );
    return index < 0 ? null : this.active.splice(index, 1)[0];
  }

  public clear(): void {
    this.active = [];
  }
}
