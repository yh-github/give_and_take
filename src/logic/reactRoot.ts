/**
 * CSS animation events React would listen for at its root.
 *
 * Chrome delivers these only while some listener for them exists, but while one does, every running CSS
 * animation wakes the main thread for a full style and paint pass at each loop boundary, even when the
 * compositor draws the animation itself. The game's ambient loops (bubbles, kelp, bobbing creatures)
 * then cost dozens of main-thread frames a second while nothing happens. No component handles these
 * events (`onAnimationStart`, `onAnimationIteration`, `onAnimationEnd`; a test keeps it that way), so
 * the root does not subscribe to them.
 */
export const IGNORED_ROOT_EVENTS: ReadonlySet<string> = new Set([
  'animationstart',
  'animationiteration',
  'animationend',
  'animationcancel'
]);

/** Runs `create(container)` (React's `createRoot`) without letting it subscribe to `IGNORED_ROOT_EVENTS`. */
export function createRootIgnoringAnimationEvents<T>(container: HTMLElement, create: (container: HTMLElement) => T): T {
  const addEventListener = container.addEventListener;
  container.addEventListener = function (
    this: HTMLElement,
    type: string,
    listener: EventListenerOrEventListenerObject,
    options?: boolean | AddEventListenerOptions
  ) {
    if (IGNORED_ROOT_EVENTS.has(type)) return;
    addEventListener.call(this, type, listener, options);
  } as typeof container.addEventListener;
  try {
    return create(container);
  } finally {
    // Drop the own-property override so the element uses the prototype method again.
    delete (container as { addEventListener?: unknown }).addEventListener;
  }
}
