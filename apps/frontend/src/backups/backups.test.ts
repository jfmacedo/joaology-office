import {
  DEFAULT_BACKUP_SETTINGS,
  isBackupOverview,
  isLiveEvent,
  type Backup,
  type BackupOverview,
} from '@office/shared';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createEventStore } from '../events/eventStore.ts';
import { I18N, I18nContext } from '../i18n/I18n.ts';
import {
  createBackup,
  restoreBackup,
  testBackup,
  saveBackupSettings,
} from '../services/backups.ts';
import { BackupDialog } from './BackupDialog.tsx';
import { BackupSettings } from './BackupSettings.tsx';
import { backupStore, createBackupStore } from './backupStore.ts';

const backup: Backup = {
  id: 'office-backup-20300101-120000-00000000',
  createdAt: Date.UTC(2030, 0, 1, 12),
  kind: 'automatic',
  state: 'ok',
  size: 2_621_440,
  local: true,
  external: false,
  contents: { employees: 7, tasks: 3, memories: 2, files: 1 },
  damagedFiles: 0,
  portable: true,
};
const overview = (change: Partial<BackupOverview> = {}): BackupOverview => ({
  settings: DEFAULT_BACKUP_SETTINGS,
  destination: null,
  destinationReady: false,
  backups: [backup],
  history: [],
  job: null,
  lastSuccessAt: backup.createdAt,
  failing: false,
  hasRecoveryKey: true,
  ...change,
});
const reply = (body: unknown, status = 200) => {
  const fetched = vi.fn<typeof fetch>(() =>
    Promise.resolve(
      new Response(status === 204 ? null : JSON.stringify(body), { status }),
    ),
  );
  vi.stubGlobal('fetch', fetched);
  return fetched;
};
afterEach(() => {
  vi.unstubAllGlobals();
  backupStore.reset();
});

async function shown(
  change: Partial<BackupOverview> = {},
  locale: 'en-GB' | 'pt-BR' = 'en-GB',
) {
  reply(overview(change));
  await backupStore.load();
  return renderToStaticMarkup(
    createElement(
      I18nContext,
      { value: I18N[locale] },
      createElement(BackupSettings),
    ),
  );
}

describe('the backups in the settings', () => {
  it('show the last success, the list and the usual settings', async () => {
    const page = await shown();
    expect(page).toContain('Last successful backup');
    expect(page).toContain('2.5');
    expect(page).toContain('Automatic');
    expect(page).toMatch(/name="keepDaily"[^>]*value="7"/);
    expect(page).toMatch(/name="keepWeekly"[^>]*value="4"/);
    expect(page).not.toContain('npm run recovery-key');
  });

  it('say what is wrong', async () => {
    const page = await shown({
      failing: true,
      hasRecoveryKey: false,
      destination: '/Volumes/Synthetic',
      backups: [{ ...backup, state: 'damaged' }],
      lastSuccessAt: null,
      history: [{ id: '1', at: 1, type: 'failed', problem: 'no_space' }],
    });
    for (const text of [
      'No backup yet',
      'not enough space',
      'npm run recovery-key',
      'not available now',
      'Damaged',
    ]) {
      expect(page).toContain(text);
    }
  });

  it('can be read in Portuguese', async () => {
    const page = await shown({ job: 'backup' }, 'pt-BR');
    expect(page).toContain('Último backup bem-sucedido');
    expect(page).toContain('Um backup está sendo feito');
    expect(page).toContain('Este Mac');
  });
});

describe('one backup', () => {
  it.each(['en-GB', 'pt-BR'] as const)('can be tested, in %s', (locale) => {
    const { backups } = I18N[locale].t;
    const show = (state: Backup['state']) =>
      renderToStaticMarkup(
        createElement(
          I18nContext,
          { value: I18N[locale] },
          createElement(BackupDialog, {
            backup: { ...backup, state },
            testedAt: undefined,
            onClose: () => {},
          }),
        ),
      );
    expect(show('ok')).toContain(`>${backups.test}</button>`);
    expect(show('ok')).toContain(backups.testHelp);
    expect(show('other_key')).not.toContain(backups.test);
  });
});

describe('the backup store', () => {
  it('asks only while somebody looks', async () => {
    const store = createBackupStore();
    const fetched = reply(overview());
    store.refresh();
    expect(fetched).not.toHaveBeenCalled();
    const stop = store.subscribe(() => {});
    store.refresh();
    await vi.waitFor(() => {
      expect(store.getState().current).toBe(true);
    }, 10_000);
    stop();
    store.disconnect();
    expect(store.getState()).toMatchObject({ current: false });
    expect(store.getState().overview).toBeDefined();
    store.reset();
    expect(store.getState().overview).toBeUndefined();
  });

  it('refuses an answer that makes no sense', () => {
    expect(isBackupOverview(overview())).toBe(true);
    for (const change of [
      { job: 'x' },
      { backups: [{ ...backup, state: 'x' }] },
      { history: [{ id: '1', at: 1, type: 'x' }] },
      { settings: { ...DEFAULT_BACKUP_SETTINGS, keepDaily: 0 } },
      { lastSuccessAt: 'today' },
    ]) {
      expect(isBackupOverview({ ...overview(), ...change })).toBe(false);
    }
  });
});

describe('what is sent', () => {
  it('has the CSRF token, and says why it was refused', async () => {
    const fetched = reply(undefined, 204);
    expect(await createBackup('token')).toBeUndefined();
    expect(fetched.mock.calls[0]?.[1]?.headers).toMatchObject({
      'x-csrf-token': 'token',
    });
    expect(await testBackup('one', 'token')).toBeUndefined();
    expect(fetched.mock.calls[1]?.[0]).toBe('/api/backups/one/test');
    for (const [error, status, failure] of [
      ['invalid_password', 401, 'invalid_password'],
      ['not_authenticated', 401, 'signed_out'],
      ['csrf_failed', 403, 'signed_out'],
      ['backup_busy', 409, 'busy'],
      ['internal_error', 500, 'unreachable'],
    ] as const) {
      reply({ error }, status);
      expect(await restoreBackup('one', 'x', 'token')).toBe(failure);
    }
    reply({ error: 'folder_synced' }, 409);
    expect(
      await saveBackupSettings(
        { ...DEFAULT_BACKUP_SETTINGS, destination: '/x' },
        'token',
      ),
    ).toBe('folder_synced');
  });
});

describe('events of the backups', () => {
  const activity = (event: 'backup-created' | 'backup-failed') => ({
    id: event,
    at: 1,
    event,
  });

  it('are known, and only a problem is also a notification', () => {
    expect(isLiveEvent({ type: 'backups' })).toBe(true);
    expect(
      isLiveEvent({ type: 'activity', activity: activity('backup-failed') }),
    ).toBe(true);
    const store = createEventStore();
    store.addActivity([activity('backup-created')]);
    expect(store.getState().notices).toEqual([]);
    store.addActivity([activity('backup-failed')]);
    expect(store.getState()).toMatchObject({
      activity: [{ kind: 'system' }, { kind: 'system' }],
      notices: [{ event: 'backup-failed', level: 'error' }],
    });
    // A repeated snapshot is not a new problem.
    store.markAllRead();
    store.addActivity([activity('backup-failed')]);
    expect(store.getState().notices[0]?.read).toBe(true);
  });
});
