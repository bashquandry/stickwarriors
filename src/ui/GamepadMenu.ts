import type { PadFrame, StickPosition } from '../input/gamepad';
import { GAMEPAD } from '../input/stickConfig';

type Direction = 'up' | 'down' | 'left' | 'right';

const ACTIVE_CLASS = 'is-gamepad-menu';

function directionOf({ x, y }: StickPosition): Direction | null {
  if (Math.max(Math.abs(x), Math.abs(y)) < 0.5) {
    return null;
  }
  if (Math.abs(x) > Math.abs(y)) {
    return x > 0 ? 'right' : 'left';
  }
  return y > 0 ? 'down' : 'up';
}

/** The gap between two spans on one axis, or zero where they overlap. */
function gap(startA: number, endA: number, startB: number, endB: number): number {
  return Math.max(0, startB - endA, startA - endB);
}

/** How far a control is in a direction, or null if it isn't that way at all. */
function distanceTo(from: DOMRect, to: DOMRect, direction: Direction): number | null {
  const isSideways = direction === 'left' || direction === 'right';
  const ahead = {
    up: from.top - to.bottom,
    down: to.top - from.bottom,
    left: from.left - to.right,
    right: to.left - from.right,
  }[direction];
  if (ahead < -4) {
    return null;
  }
  const aside = isSideways
    ? gap(from.top, from.bottom, to.top, to.bottom)
    : gap(from.left, from.right, to.left, to.right);
  // Left and right stay in their row
  if (isSideways && aside > 0) {
    return null;
  }
  const offCenter = isSideways
    ? Math.abs(from.top + from.bottom - to.top - to.bottom)
    : Math.abs(from.left + from.right - to.left - to.right);
  return Math.max(0, ahead) * 3 + aside + offCenter * 0.1;
}

function apart(a: DOMRect, b: DOMRect): number {
  return Math.hypot(a.left + a.right - b.left - b.right, a.top + a.bottom - b.top - b.bottom);
}

/** Lets a controller move between the buttons of whichever page is open, and press them. */
export class GamepadMenu {
  private modal: HTMLElement | null = null;
  private openedAt = 0;
  private lastRect: DOMRect | null = null;
  private direction: Direction | null = null;
  private nextMoveAt = 0;

  public update(frame: PadFrame | null): void {
    const modal = document.querySelector<HTMLElement>('.notebook-modal:not([hidden])');
    const now = performance.now();
    if (modal !== this.modal) {
      this.modal = modal;
      this.openedAt = now;
      this.lastRect = null;
    }
    document.body.classList.toggle(ACTIVE_CLASS, frame !== null && modal !== null);
    if (!frame || !modal) {
      this.direction = null;
      return;
    }

    const isMainMenu = modal.id === 'menu-modal';
    const current = this.currentControl(modal);
    this.move(modal, current, directionOf(frame.left), now);

    if (!isMainMenu && now - this.openedAt < GAMEPAD.menuGuardMs) {
      return;
    }
    const { pressed } = frame;
    if (pressed.has('south')) {
      const target = document.activeElement;
      if (target instanceof HTMLElement && modal.contains(target)) {
        target.click();
      }
    } else if (pressed.has('east') || (isMainMenu && pressed.has('start'))) {
      // Back leaves the page for changing buttons first, if it is open
      const done = this.controlsOf(modal).find(({ id }) => id === 'btn-pad-done');
      const back = pressed.has('east') ? done : undefined;
      (back ?? modal.querySelector<HTMLElement>('#btn-close-menu, #btn-online-close'))?.click();
    } else if (isMainMenu && (pressed.has('l1') || pressed.has('r1'))) {
      this.turnPage(modal, pressed.has('r1') ? 1 : -1);
    }
  }

  private controlsOf(modal: HTMLElement): HTMLElement[] {
    return [
      ...modal.querySelectorAll<HTMLElement>('button:not(:disabled), input:not(:disabled)'),
    ].filter((control) => control.getClientRects().length > 0);
  }

  /** The selected control. If a page change removed it, selects the one now closest to its place. */
  private currentControl(modal: HTMLElement): HTMLElement | null {
    const controls = this.controlsOf(modal);
    const focused = controls.find((control) => control === document.activeElement);
    if (focused) {
      this.lastRect = focused.getBoundingClientRect();
      return focused;
    }
    const { lastRect } = this;
    const next = lastRect
      ? controls.reduce<HTMLElement | undefined>(
          (best, control) =>
            best &&
            apart(lastRect, best.getBoundingClientRect()) <=
              apart(lastRect, control.getBoundingClientRect())
              ? best
              : control,
          undefined,
        )
      : (controls.find((control) => control.matches('.sketch-btn--cta')) ?? controls[0]);
    this.select(next);
    return next ?? null;
  }

  private select(control: HTMLElement | undefined): void {
    if (control) {
      control.focus();
      this.lastRect = control.getBoundingClientRect();
    }
  }

  private move(
    modal: HTMLElement,
    current: HTMLElement | null,
    direction: Direction | null,
    now: number,
  ): void {
    const isNew = direction !== this.direction;
    this.direction = direction;
    if (!direction || !current || (!isNew && now < this.nextMoveAt)) {
      return;
    }
    this.nextMoveAt = now + (isNew ? GAMEPAD.menuRepeatDelayMs : GAMEPAD.menuRepeatMs);

    const from = current.getBoundingClientRect();
    let best: HTMLElement | undefined;
    let bestDistance = Infinity;
    for (const control of this.controlsOf(modal)) {
      const distance =
        control === current ? null : distanceTo(from, control.getBoundingClientRect(), direction);
      if (distance !== null && distance < bestDistance) {
        best = control;
        bestDistance = distance;
      }
    }
    this.select(best);
  }

  private turnPage(modal: HTMLElement, step: 1 | -1): void {
    const tabs = [...modal.querySelectorAll<HTMLElement>('[role="tab"]')];
    const shown = tabs.findIndex((tab) => tab.getAttribute('aria-selected') === 'true');
    const tab = tabs[(shown + step + tabs.length) % tabs.length];
    tab?.click();
    this.select(tab);
  }
}
