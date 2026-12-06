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

export interface SwRegistrationLike {
  installing?: unknown;
  waiting?: unknown;
  update: () => Promise<unknown>;
}

const AUTO_CHECK_MIN_INTERVAL_MS = 60_000;
const PERIODIC_CHECK_INTERVAL_MS = 30 * 60_000;

let activeRegistration: SwRegistrationLike | null = null;
let activeSwUrl: string = '/sw.js';
let state: PwaUpdateState = {
  status: 'idle',
  lastCheckedAt: null
};
let lastAutoCheckAttemptAt = 0;
let listenersBound = false;
let periodicTimerId: ReturnType<typeof setInterval> | null = null;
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

/**
 * Checks for a newer Service Worker bundle. Automatic triggers are throttled
 * to avoid redundant checks when rapidly switching apps; manual checks run immediately.
 */
export async function checkForAppUpdate(options: { manual?: boolean } = {}): Promise<PwaUpdateStatus> {
  const { manual = false } = options;
  const now = Date.now();

  if (!manual && now - lastAutoCheckAttemptAt < AUTO_CHECK_MIN_INTERVAL_MS) {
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

    if (reg.installing || reg.waiting) {
      setState({ status: 'updating', lastCheckedAt: Date.now() });
      return 'updating';
    }

    // If an update already activated & triggered reload during update(), keep 'updating'
    if (state.status === 'updating') {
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
 * Attaches automatic foreground/online/periodic update checks to an active SW registration.
 */
export function attachPwaRegistration(
  registration: SwRegistrationLike | undefined,
  swUrl = '/sw.js'
): void {
  if (registration) {
    activeRegistration = registration;
    lastAutoCheckAttemptAt = Date.now();
    if (registration.installing || registration.waiting) {
      setState({ status: 'updating', lastCheckedAt: Date.now() });
    } else if (state.status === 'idle') {
      setState({ status: 'up-to-date', lastCheckedAt: Date.now() });
    }
  }
  if (swUrl) {
    activeSwUrl = swUrl;
  }

  if (listenersBound || typeof window === 'undefined' || typeof document === 'undefined') {
    return;
  }
  listenersBound = true;

  const triggerAutoCheck = () => {
    if (document.visibilityState === 'visible') {
      void checkForAppUpdate({ manual: false });
    }
  };

  document.addEventListener('visibilitychange', triggerAutoCheck);
  window.addEventListener('online', triggerAutoCheck);
  periodicTimerId = setInterval(() => {
    if (document.visibilityState === 'visible') {
      void checkForAppUpdate({ manual: false });
    }
  }, PERIODIC_CHECK_INTERVAL_MS);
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
  if (periodicTimerId !== null) {
    clearInterval(periodicTimerId);
    periodicTimerId = null;
  }
  subscribers.clear();
}
