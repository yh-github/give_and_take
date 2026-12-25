// The app must not reload in the middle of a level: neither by a downward swipe nor to install an update.
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  attachPwaRegistration,
  checkForAppUpdate,
  holdAppUpdateReload,
  resetPwaUpdateMonitorForTests,
  setPwaReloadHandlerForTests,
  triggerAppUpdateReload
} from '../src/logic/pwaUpdates.ts';

const reload = vi.fn();

beforeEach(() => {
  resetPwaUpdateMonitorForTests();
  reload.mockClear();
  setPwaReloadHandlerForTests(reload);
});
afterEach(() => {
  resetPwaUpdateMonitorForTests();
  vi.unstubAllGlobals();
});

const register = (extra = {}) => {
  const reg = { installing: null, waiting: null, update: vi.fn(async () => {}), unregister: vi.fn(async () => true), ...extra };
  attachPwaRegistration(reg, '/sw.js');
  return reg;
};
const serveVersion = version =>
  vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, json: async () => ({ version }) })));

describe('App reloads', () => {
  it('turns off pull-to-refresh on the page', () => {
    const css = readFileSync(new URL('../index.css', import.meta.url), 'utf8');
    expect(css).toMatch(/html, body, #root \{[^}]*overscroll-behavior: none;/);
  });

  it('reloads for an update at once in the menus', () => {
    holdAppUpdateReload(false);
    triggerAppUpdateReload();
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('keeps an update waiting while a level is played, and installs it once when the level is left', () => {
    holdAppUpdateReload(true);
    triggerAppUpdateReload();
    triggerAppUpdateReload();
    expect(reload).not.toHaveBeenCalled();
    holdAppUpdateReload(false);
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('leaves the caches of the running level alone until it is left', async () => {
    serveVersion('v99.0.0');
    const reg = register();
    holdAppUpdateReload(true);
    await checkForAppUpdate({ bypassThrottle: true });
    expect(reg.unregister).not.toHaveBeenCalled();
    holdAppUpdateReload(false);
    await vi.waitFor(() => expect(reload).toHaveBeenCalledTimes(1));
    expect(reg.unregister).toHaveBeenCalledTimes(1);
  });

  it('installs at once when the player asks for it in the middle of a level', async () => {
    register();
    holdAppUpdateReload(true);
    triggerAppUpdateReload();
    expect(await checkForAppUpdate({ manual: true })).toBe('updating');
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('goes back to waiting after a manual check that found nothing', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: false })));
    register();
    holdAppUpdateReload(true);
    expect(await checkForAppUpdate({ manual: true })).toBe('up-to-date');
    triggerAppUpdateReload();
    expect(reload).not.toHaveBeenCalled();
  });
});
