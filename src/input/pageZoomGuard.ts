/** The on-screen controls. They listen to pointer events only, so their touch events are free to cancel. */
const CONTROL_SELECTOR = '.touch-zone, .weapon-btn';
const ZOOMED_CLASS = 'is-page-zoomed';
const ZOOMED_SCALE = 1.01;

/**
 * Stops the browser zooming the page during play. Safari on iPad and iPhone ignores
 * `user-scalable=no`, so it can read a thumb on each stick as a pinch, or quick taps as a
 * double-tap zoom.
 *
 * If the page is zoomed anyway, a pinch that starts off the controls still works, so the
 * player is never stuck zoomed in. The `is-page-zoomed` rule in style.css allows it.
 */
export function installPageZoomGuard(): void {
  let fingers = 0;
  let pinchAllowed = false;

  const isZoomed = (): boolean => (window.visualViewport?.scale ?? 1) > ZOOMED_SCALE;
  const isOnControl = (touch: Touch): boolean =>
    touch.target instanceof Element && touch.target.closest(CONTROL_SELECTOR) !== null;
  const block = (e: Event): void => {
    if (e.cancelable) {
      e.preventDefault();
    }
  };

  const onTouchesChanged = (e: TouchEvent): void => {
    fingers = e.touches.length;
    pinchAllowed = isZoomed() && !Array.from(e.touches).some(isOnControl);
    if (e.type === 'touchstart' && Array.from(e.changedTouches).some(isOnControl)) {
      block(e);
    }
  };
  const onTouchMove = (e: TouchEvent): void => {
    if (e.touches.length > 1 && !pinchAllowed) {
      block(e);
    }
  };
  // Safari's own pinch events. A Mac trackpad sends them too, with no fingers on the screen.
  const onGesture = (e: Event): void => {
    if (fingers > 0 && !pinchAllowed) {
      block(e);
    }
  };
  const syncZoomedClass = (): void => {
    document.documentElement.classList.toggle(ZOOMED_CLASS, isZoomed());
  };

  const options = { capture: true, passive: false };
  for (const type of ['touchstart', 'touchend', 'touchcancel'] as const) {
    document.addEventListener(type, onTouchesChanged, options);
  }
  document.addEventListener('touchmove', onTouchMove, options);
  for (const type of ['gesturestart', 'gesturechange']) {
    document.addEventListener(type, onGesture, options);
  }
  window.visualViewport?.addEventListener('resize', syncZoomedClass);
  syncZoomedClass();
}
