import { rm } from 'node:fs/promises';
import { join } from 'node:path';
import type {
  ApiErrorCode,
  Backup,
  BackupChoices,
  BackupEvent,
  BackupJob,
  BackupKind,
  BackupOverview,
  BackupState,
} from '@office/shared';
import { NO_AUDIT, type Recorder } from '../audit/recorder.ts';
import type { Live } from '../live/live.ts';
import type { Storage } from '../storage/database.ts';
import { isFreeOrFolder } from '../storage/paths.ts';
import type { KeyStore } from '../storage/keychain.ts';
import { hasRecoveryKey } from '../storage/keys.ts';
import { isRestorePending, STAGING } from '../storage/restoreJournal.ts';
import { createBackup } from './create.ts';
import { checkDestination, DESTINATION_FOLDER } from './destination.ts';
import {
  backupNames,
  BackupError,
  copyBackup,
  deleteBackup,
  isBackupName,
  openManifest,
  problemOf,
  readHeader,
  removeUnfinished,
  verifyBackup,
  type Header,
  type Manifest,
} from './format.ts';
import { createRecords } from './records.ts';
import {
  keepAudit,
  prepareRestore,
  removeTests,
  replaceData,
  testRestore,
} from './restore.ts';
import { expired, isDue, olderThan } from './retention.ts';

/** How often it is checked whether a backup is due. */
const CHECK_EVERY = 10 * 60_000;
/** The start of the office should not wait for it. */
const FIRST_CHECK = 60_000;
/** After a failure, such as a full disk. */
const RETRY_AFTER = 60 * 60_000;

const REFUSALS: Partial<Record<string, ApiErrorCode>> = {
  damaged: 'backup_damaged',
  other_key: 'backup_other_key',
  too_new: 'backup_too_new',
  unreachable: 'not_found',
  no_space: 'storage_full',
  no_access: 'folder_protected',
};

export interface BackupPlace {
  /** The private folder of the office. */
  base: string;
  store: KeyStore;
  /**
   * Closes the office, does this with the database, and opens it again. The
   * database is still open when it begins.
   */
  restart: (between: () => Promise<void>) => void;
  /** Whether the last restart restored something. */
  outcome?: 'backup-restored' | 'restore-failed' | undefined;
  checkEvery?: number;
  firstCheck?: number;
}

interface BackupsOptions extends BackupPlace {
  storage: Storage;
  live: Live;
  audit?: Recorder;
  /** Without a password there is nothing to keep yet. */
  isSetUp: () => boolean;
  onProblem?: (problem: string) => void;
  now?: () => number;
}

/** One that the rule of the CEO about old backups would delete. */
export type OldBackup = Pick<Backup, 'id' | 'createdAt' | 'kind'>;

interface Found {
  root: string;
  name: string;
  header?: Header;
  manifest?: Manifest;
  state: BackupState;
}

export const backupFolder = (base: string) => join(base, 'backups');

/**
 * Makes, checks, copies, deletes and restores backups, one after another.
 * Nothing is ever sent anywhere: a copy goes only to a folder on this
 * computer or its disks that the CEO has chosen.
 */
export function createBackups({
  base,
  store,
  restart,
  outcome,
  storage,
  live,
  audit = NO_AUDIT,
  isSetUp,
  onProblem = () => {},
  now = Date.now,
  checkEvery = CHECK_EVERY,
  firstCheck = FIRST_CHECK,
}: BackupsOptions) {
  const { cipher } = storage;
  const local = backupFolder(base);
  const records = createRecords(base, now);
  let job: BackupJob | null = null;
  let working: Promise<unknown> = Promise.resolve();
  let closed = false;
  const timers: NodeJS.Timeout[] = [];

  const changed = () => {
    live.publish({ type: 'backups' });
  };
  const note = (event: Omit<BackupEvent, 'id' | 'at'>) => {
    try {
      records.add(event);
    } catch {
      onProblem('The history could not be saved');
    }
  };

  /** One at a time. Refuses instead of waiting. */
  function start<Result>(
    kind: BackupJob,
    work: () => Promise<Result>,
  ): Promise<Result> | undefined {
    if (job || closed) return undefined;
    job = kind;
    changed();
    const result = work().finally(() => {
      job = null;
      changed();
    });
    working = result.catch(() => undefined);
    return result;
  }

  /** Backups whose latest check failed, by the time they were made. */
  function knownDamaged(): Set<number> {
    const damaged = new Set<number>();
    for (const { type, problem, backupAt } of records.history().reverse()) {
      if (backupAt === undefined) continue;
      if (type === 'verified' || type === 'tested') damaged.delete(backupAt);
      if (type === 'verify-failed' && problem === 'damaged') {
        damaged.add(backupAt);
      }
    }
    return damaged;
  }

  async function find(
    root: string,
    name: string,
    damaged = knownDamaged(),
  ): Promise<Found> {
    let header: Header | undefined;
    try {
      header = await readHeader(join(root, name));
      const manifest = openManifest(header, cipher);
      const state = damaged.has(header.createdAt) ? 'damaged' : 'ok';
      return { root, name, header, manifest, state };
    } catch (error) {
      const problem = problemOf(error);
      const state =
        problem === 'other_key' || problem === 'too_new' ? problem : 'damaged';
      return { root, name, state, ...(header && { header }) };
    }
  }

  const readAll = async (root: string) => {
    const names = await backupNames(root);
    const damaged = knownDamaged();
    return Promise.all(names.map((name) => find(root, name, damaged)));
  };

  /** Undefined while the disk isn't connected, or nothing was chosen. */
  async function external(): Promise<string | undefined> {
    const chosen = records.destination();
    if (chosen === null) return undefined;
    const checked = await checkDestination(chosen.path, base);
    if (
      !('path' in checked) ||
      (chosen.otherDisk && !checked.otherDisk) ||
      // It was a real path when it was chosen. Now a link leads elsewhere.
      checked.path !== chosen.path
    ) {
      return undefined;
    }
    const root = join(checked.path, DESTINATION_FOLDER);
    return isFreeOrFolder(root) ? root : undefined;
  }

  const timeOf = ({ name, header }: Found) => {
    if (header) return header.createdAt;
    // Its name is all that is left.
    const [, year, month, day, hour, minute, second] =
      /-(\d{4})(\d\d)(\d\d)-(\d\d)(\d\d)(\d\d)-/.exec(name)?.map(Number) ?? [];
    const time = new Date(
      year ?? 1970,
      (month ?? 1) - 1,
      day,
      hour,
      minute,
      second,
    ).getTime();
    return Number.isSafeInteger(time) && time > 0 ? time : 0;
  };

  function describe(places: readonly Found[]): Backup {
    // A complete one tells more than a damaged one.
    const best = places.find(({ state }) => state === 'ok') ?? places[0]!;
    const { name, header, manifest } = best;
    return {
      id: name,
      createdAt: timeOf(best),
      kind: header?.kind ?? 'manual',
      state: places.some(({ state }) => state === 'damaged')
        ? 'damaged'
        : best.state,
      size: manifest?.parts.reduce((sum, { size }) => sum + size, 0) ?? 0,
      local: places.some(({ root }) => root === local),
      external: places.some(({ root }) => root !== local),
      ...(manifest && { contents: manifest.contents }),
      damagedFiles: manifest?.damagedFiles.length ?? 0,
      portable: header?.keys.recovery !== undefined,
    };
  }

  /** Where a backup is, the local one first. */
  async function placesOf(name: string): Promise<Found[]> {
    if (!isBackupName(name)) return [];
    const roots = [local, await external()].filter(
      (root) => root !== undefined,
    );
    const found: Found[] = [];
    for (const root of roots) {
      const names: string[] = await backupNames(root).catch(() => []);
      if (names.includes(name)) found.push(await find(root, name));
    }
    return found;
  }

  /** Only complete automatic backups of this office are ever cleared away. */
  async function clearExpired(root: string) {
    const complete = (await readAll(root)).flatMap((one) =>
      one.state === 'ok' && one.header?.kind === 'automatic'
        ? [{ name: one.name, createdAt: one.header.createdAt }]
        : [],
    );
    for (const { name, createdAt } of expired(complete, records.settings())) {
      await deleteBackup(root, name);
      if (root === local) {
        note({ type: 'expired', kind: 'automatic', backupAt: createdAt });
      }
      audit.record({ type: 'backup-deleted', backupId: name });
    }
  }

  /** The complete ones in one place, and which of them are too old. */
  async function tooOld(root: string, before: number) {
    const complete = (await readAll(root)).flatMap(({ name, state, header }) =>
      state === 'ok' && header
        ? [{ id: name, createdAt: header.createdAt, kind: header.kind }]
        : [],
    );
    return { complete, old: olderThan<OldBackup>(complete, before) };
  }

  const placesNow = async () => {
    const root = await external();
    return root === undefined ? [local] : [local, root];
  };

  /**
   * Before the first one goes, the newest one is read completely. If that
   * can't be used, all the others stay.
   */
  async function removeOlderIn(
    root: string,
    before: number,
    isStopped: () => boolean,
  ): Promise<void> {
    const { complete, old } = await tooOld(root, before);
    if (old.length === 0) return;
    const newest = complete.toSorted(
      (one, other) => other.createdAt - one.createdAt,
    )[0]!;
    try {
      await verifyBackup(join(root, newest.id), cipher);
    } catch (error) {
      const reason = problemOf(error);
      const { id, kind, createdAt: backupAt } = newest;
      note({ type: 'verify-failed', problem: reason, kind, backupAt });
      audit.record({ type: 'backup-refused', backupId: id, reason });
      return;
    }
    for (const { id, kind, createdAt: backupAt } of old) {
      if (isStopped()) return;
      await deleteBackup(root, id);
      if (root === local) note({ type: 'expired', kind, backupAt });
      audit.record({ type: 'backup-deleted', backupId: id });
    }
  }

  const newestComplete = async () =>
    (await readAll(local))
      .filter(({ state }) => state === 'ok')
      .toSorted((one, other) => timeOf(other) - timeOf(one))[0];

  /** Brings the newest backup to the chosen folder, if it isn't there yet. */
  async function copyOut(): Promise<void> {
    if (records.destination() === null) return;
    const newest = await newestComplete();
    if (!newest) return;
    const about = {
      backupAt: timeOf(newest),
      ...(newest.header && { kind: newest.header.kind }),
    };
    try {
      const root = await external();
      if (root === undefined) throw new BackupError('unreachable');
      if ((await backupNames(root)).includes(newest.name)) return;
      await removeUnfinished(root);
      await copyBackup(join(local, newest.name), root, newest.name, cipher);
      note({ type: 'copied', ...about });
      await clearExpired(root);
    } catch (error) {
      const problem = problemOf(error);
      // Said once for each backup, and not at every check.
      const said = records
        .history()
        .some(
          (event) =>
            event.type === 'copy-failed' &&
            event.backupAt === about.backupAt &&
            event.problem === problem,
        );
      if (!said) note({ type: 'copy-failed', problem, ...about });
    }
  }

  async function make(kind: BackupKind): Promise<void> {
    try {
      const { manifest, name } = await createBackup({
        base,
        storage,
        root: local,
        kind,
        now: now(),
      });
      note({ type: 'created', kind, backupAt: manifest.createdAt });
      live.add({ event: 'backup-created' });
      audit.record({ type: 'backup-created', backupId: name, kind });
    } catch (error) {
      note({ type: 'failed', kind, problem: problemOf(error) });
      live.add({ event: 'backup-failed' });
      const reason = problemOf(error);
      audit.record({ type: 'backup-failed', kind, reason });
      onProblem(`No backup could be made: ${problemOf(error)}`);
      throw error;
    }
    try {
      await clearExpired(local);
    } catch {
      onProblem('Old backups could not be deleted');
    }
    await copyOut();
  }

  /** Makes a backup if one is due. */
  async function check(): Promise<void> {
    if (job || closed || !isSetUp()) return;
    const { automatic, frequency } = records.settings();
    const history = records.history();
    const failedAt = history.find(
      ({ type, kind }) => type === 'failed' && kind === 'automatic',
    )?.at;
    const recentlyFailed =
      failedAt !== undefined && Math.abs(now() - failedAt) < RETRY_AFTER;
    const latest = (await readAll(local))
      .filter(
        ({ state, header }) => state === 'ok' && header?.kind === 'automatic',
      )
      .map(timeOf)
      .toSorted((one, other) => other - one)[0];
    if (automatic && !recentlyFailed && isDue(frequency, latest, now())) {
      await start('backup', () => make('automatic'))?.catch(() => undefined);
    } else if (await isCopyMissing()) {
      await start('backup', copyOut);
    }
  }

  /** The disk was connected after the last backup. */
  async function isCopyMissing(): Promise<boolean> {
    const root = await external();
    if (root === undefined) return false;
    const newest = await newestComplete();
    return !!newest && !(await backupNames(root)).includes(newest.name);
  }

  const quietly = () => {
    check().catch(() => {
      onProblem('It could not be checked whether a backup is due');
    });
  };

  /** Looks at a backup in every place where it is, and notes the result. */
  async function examine(
    name: string,
    kind: 'verify' | 'test',
    success: 'verified' | 'tested',
    look: (path: string) => Promise<unknown>,
  ): Promise<ApiErrorCode | undefined> {
    const places = await placesOf(name);
    if (places.length === 0) return 'not_found';
    const [{ header }] = places as [Found];
    const about = {
      ...(header && { kind: header.kind, backupAt: header.createdAt }),
    };
    const begun = start(kind, async () => {
      try {
        for (const { root } of places) await look(join(root, name));
        note({ type: success, ...about });
      } catch (error) {
        const reason = problemOf(error);
        note({ type: 'verify-failed', problem: reason, ...about });
        audit.record({ type: 'backup-refused', backupId: name, reason });
        throw error;
      }
    });
    if (!begun) return 'backup_busy';
    try {
      await begun;
      return undefined;
    } catch (error) {
      return REFUSALS[problemOf(error)] ?? 'internal_error';
    }
  }

  return {
    async overview(): Promise<BackupOverview> {
      const chosen = records.destination();
      const root = await external();
      const found = (
        await Promise.all([
          readAll(local).catch(() => {
            onProblem('The folder of the backups can not be read');
            return [];
          }),
          root === undefined ? [] : readAll(root).catch(() => []),
        ])
      ).flat();
      const backups = [...new Set(found.map(({ name }) => name))]
        .map((name) => describe(found.filter((one) => one.name === name)))
        .toSorted((one, other) => other.createdAt - one.createdAt);
      const history = records.history();
      return {
        settings: records.settings(),
        destination: chosen?.path ?? null,
        destinationReady: root !== undefined,
        backups,
        history,
        job,
        lastSuccessAt:
          backups.find(({ state, kind }) => {
            return state === 'ok' && kind !== 'before-restore';
          })?.createdAt ?? null,
        failing:
          history.find(({ type }) => type === 'created' || type === 'failed')
            ?.type === 'failed',
        hasRecoveryKey: hasRecoveryKey(join(base, 'database')),
      };
    },

    async choose({
      destination,
      ...settings
    }: BackupChoices): Promise<ApiErrorCode | undefined> {
      if (destination !== null && destination !== records.destination()?.path) {
        const checked = await checkDestination(destination, base);
        if ('problem' in checked) return checked.problem;
        records.saveDestination(checked);
      } else if (destination === null) records.saveDestination(null);
      records.saveSettings(settings);
      changed();
      quietly();
      return undefined;
    },

    /** Returns as soon as it has begun. */
    create(): ApiErrorCode | undefined {
      const begun = start('backup', () => make('manual'));
      if (!begun) return 'backup_busy';
      // Whatever went wrong is in the history.
      begun.catch(() => undefined);
      return undefined;
    },

    /** Reads everything again and compares it. */
    verify: (name: string) =>
      examine(name, 'verify', 'verified', (path) => verifyBackup(path, cipher)),

    /** Restores it in a folder of its own, and changes nothing. */
    async test(name: string): Promise<ApiErrorCode | undefined> {
      const problem = await examine(name, 'test', 'tested', (path) =>
        testRestore({ base, path, store, now: now() }),
      );
      if (!problem) audit.record({ type: 'backup-tested', backupId: name });
      return problem;
    },

    async remove(name: string): Promise<ApiErrorCode | undefined> {
      const places = await placesOf(name);
      if (places.length === 0) return 'not_found';
      if (job || closed) return 'backup_busy';
      for (const place of places) {
        await deleteBackup(place.root, name);
        if (place.root !== local && places.length > 1) continue;
        note({
          type: 'deleted',
          backupAt: timeOf(place),
          ...(place.header && { kind: place.header.kind }),
        });
        audit.record({ type: 'backup-deleted', backupId: name });
      }
      changed();
      return undefined;
    },

    /**
     * Prepares and checks everything first. Only then the office closes for a
     * moment, keeps its present state as a backup and opens with the restored
     * data. If anything fails before the last step, nothing has changed.
     */
    async restore(name: string): Promise<ApiErrorCode | undefined> {
      const places = await placesOf(name);
      const [place] = places;
      if (!place) return 'not_found';
      const about = {
        backupAt: timeOf(place),
        ...(place.header && { kind: place.header.kind }),
      };
      const begun = start('restore', async () => {
        let problem: unknown;
        for (const { root } of places) {
          try {
            const path = join(root, name);
            return await prepareRestore({ base, path, store, now: now() });
          } catch (error) {
            // The other copy can still be complete.
            problem ??= error;
          }
        }
        throw problem;
      });
      if (!begun) return 'backup_busy';
      let prepared: Awaited<typeof begun>;
      try {
        prepared = await begun;
      } catch (error) {
        const problem = problemOf(error);
        note({ type: 'restore-failed', problem, ...about });
        audit.record({
          type: 'restore-failed',
          backupId: name,
          reason: problem,
        });
        changed();
        return REFUSALS[problem] ?? 'internal_error';
      }
      job = 'restore';
      changed();
      restart(async () => {
        try {
          // Nothing can change any more, so this is the very last state.
          const kind = 'before-restore';
          const kept = await createBackup({
            base,
            storage,
            root: local,
            kind,
            now: now(),
          });
          note({ type: 'created', kind, backupAt: kept.manifest.createdAt });
          audit.record({ type: 'backup-created', backupId: kept.name, kind });
          await keepAudit({
            base,
            store,
            present: storage,
            backupId: name,
            now,
            onProblem,
          });
          storage.database.close();
          replaceData(base, prepared, { keepAside: false, now: now() });
          note({ type: 'restored', ...about });
        } catch (error) {
          await prepared.discard();
          if (isRestorePending(base)) throw error;
          note({ type: 'restore-failed', problem: problemOf(error), ...about });
          throw error;
        }
      });
      return undefined;
    },

    /** Something else that must never meet a backup or a restore. */
    exclusively: <Result>(work: () => Promise<Result>) =>
      start('cleanup', work),

    /** What the rule about old backups would delete now, everywhere. */
    async olderThan(before: number): Promise<OldBackup[]> {
      const found = new Map<string, OldBackup>();
      // Without a rule, no disk has to be read.
      for (const root of before > 0 ? await placesNow() : []) {
        for (const one of (await tooOld(root, before)).old) {
          found.set(one.id, one);
        }
      }
      return [...found.values()].toSorted(
        (one, other) => other.createdAt - one.createdAt,
      );
    },

    /** Only inside `exclusively`. Stops before the next one if it has to. */
    async removeOlder(before: number, isStopped: () => boolean): Promise<void> {
      for (const root of before > 0 ? await placesNow() : []) {
        await removeOlderIn(root, before, isStopped);
      }
    },

    /** Only once this is certainly the only backend. */
    start() {
      if (outcome) live.add({ event: outcome });
      // The other one is in the restored data already.
      if (outcome === 'restore-failed') {
        audit.record({ type: 'restore-failed' });
      }
      const clear = async () => {
        records.removeUnfinished();
        await removeUnfinished(local);
        await rm(join(base, STAGING), { recursive: true, force: true });
        await removeTests(base);
      };
      void clear().catch(() => {
        onProblem('An interrupted backup could not be cleared away');
      });
      timers.push(
        setTimeout(quietly, firstCheck),
        setInterval(quietly, checkEvery),
      );
      for (const timer of timers) timer.unref();
    },

    /** Resolves when nothing uses the database any more. */
    async stop(): Promise<void> {
      closed = true;
      for (const timer of timers) clearTimeout(timer);
      await working;
    },
  };
}

export type Backups = ReturnType<typeof createBackups>;
