export type PwaUpdateStatus =
  | 'idle'
  | 'checking'
  | 'up-to-date'
  | 'updating'
  | 'offline'
  | 'unavailable'
  | 'error';

export interface PwaUpdateState {
  status: PwaUpdateStatus;
  lastCheckedAt: number | null;
}

export interface SwWorkerLike {
  state?: string;
  postMessage?: (message: unknown) => void;
}

export interface SwRegistrationLike {
  installing?: SwWorkerLike | unknown | null;
  waiting?: SwWorkerLike | unknown | null;
  update: () => Promise<unknown>;
  unregister?: () => Promise<boolean>;
}

const AUTO_CHECK_MIN_INTERVAL_MS = 60_000;
const PERIODIC_CHECK_INTERVAL_MS = 30 * 60_000;
const RECOVERY_SESSION_KEY = 'give_and_take_pwa_recovery_version';

const CURRENT_APP_VERSION =
  typeof __APP_VERSION__ !== 'undefined' && __APP_VERSION__ ? __APP_VERSION__ : 'dev';

let activeRegistration: SwRegistrationLike | null = null;
let activeSwUrl: string = '/sw.js';
let state: PwaUpdateState = {
  status: 'idle',
  lastCheckedAt: null
};
let lastAutoCheckAttemptAt = 0;
let listenersBound = false;
let controllerChangeBound = false;
let hadControllerOnInit = false;
let isReloadingForUpdate = false;
/** While a level is played the page must not reload under the player's hands. */
let isReloadHeld = false;
let heldReload: (() => void) | null = null;
/** The player asked for the update: it does not wait. */
let isManualUpdate = false;
let periodicTimerId: ReturnType<typeof setInterval> | null = null;
let reloadPageFn: () => void = () => {
  if (typeof window !== 'undefined' && window.location?.reload) {
    window.location.reload();
  }
};
const subscribers = new Set<(next: PwaUpdateState) => void>();

function setState(patch: Partial<PwaUpdateState>) {
  state = { ...state, ...patch };
  for (const listener of subscribers) {
    listener(state);
  }
}

export function getPwaUpdateState(): PwaUpdateState {
  return state;
}

export function subscribePwaUpdateState(
  listener: (next: PwaUpdateState) => void
): () => void {
  subscribers.add(listener);
  listener(state);
  return () => {
    subscribers.delete(listener);
  };
}

export function markPwaUpdating() {
  setState({ status: 'updating' });
}

/** Runs `reload` now, or when the level that is being played is left. */
function whenReloadIsWelcome(reload: () => void): void {
  if (isReloadHeld && !isManualUpdate) heldReload ??= reload;
  else reload();
}

/** `true` while a level is played: updates that arrive wait. `false` lets a waiting one through. */
export function holdAppUpdateReload(hold: boolean): void {
  isReloadHeld = hold;
  if (!hold) releaseHeldReload();
}

function releaseHeldReload(): void {
  const reload = heldReload;
  heldReload = null;
  reload?.();
}

export function triggerAppUpdateReload(): void {
  whenReloadIsWelcome(() => {
    if (isReloadingForUpdate) return;
    isReloadingForUpdate = true;
    setState({ status: 'updating' });
    reloadPageFn();
  });
}

function nudgeWaitingWorker(reg: SwRegistrationLike | null | undefined): boolean {
  const waiting = reg?.waiting as SwWorkerLike | null | undefined;
  if (!waiting) return false;
  try {
    waiting.postMessage?.({ type: 'SKIP_WAITING' });
  } catch {
    // Ignore postMessage failures
  }
  return true;
}

function bindControllerChangeListener(): void {
  if (controllerChangeBound) return;
  if (typeof navigator === 'undefined' || !navigator.serviceWorker?.addEventListener) return;
  controllerChangeBound = true;
  hadControllerOnInit = Boolean(navigator.serviceWorker.controller);
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    // Only auto-reload when replacing an existing controller (never on brand-new first install)
    if (hadControllerOnInit) {
      triggerAppUpdateReload();
    } else {
      hadControllerOnInit = true;
    }
  });
}

async function resolveRegistration(): Promise<SwRegistrationLike | null> {
  if (activeRegistration) return activeRegistration;
  if (typeof navigator !== 'undefined' && navigator.serviceWorker?.getRegistration) {
    try {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg) {
        activeRegistration = reg;
        return reg;
      }
    } catch {
      return null;
    }
  }
  return null;
}

function resolveVersionUrl(): string {
  try {
    if (typeof window !== 'undefined' && window.location?.href) {
      const swBase = new URL(activeSwUrl || '/sw.js', window.location.href);
      return new URL(`version.json?t=${Date.now()}`, swBase).toString();
    }
  } catch {
    // Fallback below
  }
  return `/version.json?t=${Date.now()}`;
}

async function fetchRemoteAppVersion(): Promise<string | null> {
  if (typeof fetch !== 'function') return null;
  if (!CURRENT_APP_VERSION || CURRENT_APP_VERSION === 'dev') return null;
  try {
    const res = await fetch(resolveVersionUrl(), {
      cache: 'no-store',
      headers: {
        cache: 'no-store',
        'cache-control': 'no-cache'
      }
    });
    if (!res?.ok || typeof res.json !== 'function') return null;
    const data = await res.json();
    if (data && typeof data.version === 'string' && data.version.startsWith('v')) {
      return data.version;
    }
    return null;
  } catch {
    return null;
  }
}

async function recoverFromStaleCache(
  reg: SwRegistrationLike,
  remoteVersion: string
): Promise<boolean> {
  try {
    if (typeof window !== 'undefined' && window.sessionStorage) {
      if (window.sessionStorage.getItem(RECOVERY_SESSION_KEY) === remoteVersion) {
        return false;
      }
      window.sessionStorage.setItem(RECOVERY_SESSION_KEY, remoteVersion);
    }
  } catch {
    // Continue even if sessionStorage is restricted
  }

  try {
    await reg.unregister?.();
  } catch {
    // Ignore unregister errors
  }

  try {
    if (typeof caches !== 'undefined' && caches?.keys) {
      const keys = await caches.keys();
      await Promise.all(keys.map((key) => caches.delete(key)));
    }
  } catch {
    // Ignore cache cleanup errors
  }

  triggerAppUpdateReload();
  return true;
}

/**
 * Checks for a newer Service Worker bundle or deployed `version.json`.
 * Automatic triggers are throttled to 60s unless `bypassThrottle` or `manual` is set.
 */
export async function checkForAppUpdate(
  options: { manual?: boolean; bypassThrottle?: boolean } = {}
): Promise<PwaUpdateStatus> {
  if (!options.manual) return runUpdateCheck(options);
  isManualUpdate = true;
  if (heldReload) {
    releaseHeldReload();
    return 'updating';
  }
  const status = await runUpdateCheck(options);
  // Nothing to install after all: the next update waits for the end of the level again.
  if (status !== 'updating') isManualUpdate = false;
  return status;
}

async function runUpdateCheck(options: { manual?: boolean; bypassThrottle?: boolean }): Promise<PwaUpdateStatus> {
  const { manual = false, bypassThrottle = false } = options;
  const now = Date.now();

  if (!manual && !bypassThrottle && now - lastAutoCheckAttemptAt < AUTO_CHECK_MIN_INTERVAL_MS) {
    return state.status;
  }

  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    setState({ status: 'offline' });
    return 'offline';
  }

  const reg = await resolveRegistration();
  if (!reg) {
    if (manual) {
      setState({ status: 'unavailable' });
    }
    return 'unavailable';
  }

  lastAutoCheckAttemptAt = now;
  setState({ status: 'checking' });

  try {
    if (typeof fetch === 'function' && activeSwUrl) {
      await fetch(activeSwUrl, {
        cache: 'no-store',
        headers: {
          cache: 'no-store',
          'cache-control': 'no-cache'
        }
      });
    }
    await reg.update();

    if (nudgeWaitingWorker(reg) || reg.installing) {
      setState({ status: 'updating', lastCheckedAt: Date.now() });
      return 'updating';
    }

    // If an update already activated & triggered reload during update(), keep 'updating'
    if (state.status === 'updating' || isReloadingForUpdate) {
      return 'updating';
    }

    // Fallback check against uncached version.json in case sw.js itself was cached by CDN/browser
    const remoteVersion = await fetchRemoteAppVersion();
    if (remoteVersion && remoteVersion !== CURRENT_APP_VERSION) {
      setState({ status: 'updating', lastCheckedAt: Date.now() });
      // Recovery empties the caches the running level still draws from, so it waits together with the reload.
      if (isReloadHeld && !manual) whenReloadIsWelcome(() => void recoverFromStaleCache(reg, remoteVersion));
      else await recoverFromStaleCache(reg, remoteVersion);
      return 'updating';
    }

    setState({ status: 'up-to-date', lastCheckedAt: Date.now() });
    return 'up-to-date';
  } catch {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      setState({ status: 'offline' });
      return 'offline';
    }
    setState({ status: 'error' });
    return 'error';
  }
}

/**
 * Attaches automatic startup, foreground, online, and periodic update checks
 * to an active SW registration.
 */
export function attachPwaRegistration(
  registration: SwRegistrationLike | undefined,
  swUrl = '/sw.js',
  options: { checkImmediately?: boolean } = {}
): void {
  const { checkImmediately = false } = options;

  bindControllerChangeListener();

  if (registration) {
    activeRegistration = registration;
    lastAutoCheckAttemptAt = Date.now();
    if (nudgeWaitingWorker(registration) || registration.installing) {
      setState({ status: 'updating', lastCheckedAt: Date.now() });
    } else if (state.status === 'idle') {
      setState({ status: 'up-to-date', lastCheckedAt: Date.now() });
    }
  }
  if (swUrl) {
    activeSwUrl = swUrl;
  }

  if (!listenersBound && typeof window !== 'undefined' && typeof document !== 'undefined') {
    listenersBound = true;

    const triggerAutoCheck = () => {
      if (document.visibilityState === 'visible') {
        void checkForAppUpdate({ manual: false });
      }
    };

    const handlePageShow = (event: PageTransitionEvent) => {
      if (event.persisted) {
        void checkForAppUpdate({ manual: false });
      }
    };

    document.addEventListener('visibilitychange', triggerAutoCheck);
    window.addEventListener('online', triggerAutoCheck);
    window.addEventListener('pageshow', handlePageShow);
    periodicTimerId = setInterval(() => {
      if (document.visibilityState === 'visible') {
        void checkForAppUpdate({ manual: false });
      }
    }, PERIODIC_CHECK_INTERVAL_MS);
  }

  if (checkImmediately && registration) {
    void checkForAppUpdate({ manual: false, bypassThrottle: true });
  }
}

/**
 * Overrides reload handler for unit tests.
 */
export function setPwaReloadHandlerForTests(handler: () => void): void {
  reloadPageFn = handler;
}

/**
 * Resets internal state (for unit tests).
 */
export function resetPwaUpdateMonitorForTests(): void {
  activeRegistration = null;
  activeSwUrl = '/sw.js';
  state = { status: 'idle', lastCheckedAt: null };
  lastAutoCheckAttemptAt = 0;
  listenersBound = false;
  controllerChangeBound = false;
  hadControllerOnInit = false;
  isReloadingForUpdate = false;
  isReloadHeld = false;
  heldReload = null;
  isManualUpdate = false;
  reloadPageFn = () => {
    if (typeof window !== 'undefined' && window.location?.reload) {
      window.location.reload();
    }
  };
  if (periodicTimerId !== null) {
    clearInterval(periodicTimerId);
    periodicTimerId = null;
  }
  subscribers.clear();
}
