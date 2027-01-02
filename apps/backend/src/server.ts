import { createServer } from 'node:http';
import { join } from 'node:path';
import type { Ai } from './ai/ai.ts';
import { createModelSettings } from './ai/modelSettings.ts';
import { createSettingsMemory, type SettingsStore } from './ai/settingsFile.ts';
import type { Audit } from './audit/audit.ts';
import { createApp, type AppOptions } from './api/app.ts';
import { attachEvents, type EventsOptions } from './api/events.ts';
import { createBackups, type BackupPlace } from './backups/backups.ts';
import { createFigures } from './figures/figures.ts';
import { createFiles } from './files/files.ts';
import { createReading } from './files/reading.ts';
import type { Vault } from './files/vault.ts';
import { createConversations } from './conversations/conversations.ts';
import { createLive } from './live/live.ts';
import { createMeetings } from './meetings/meetings.ts';
import { createMemories } from './memories/memories.ts';
import { createPresence } from './live/presence.ts';
import { createDeletion } from './privacy/deletion.ts';
import { createPrivacy } from './privacy/privacy.ts';
import { createRetention } from './privacy/retention.ts';
import { createUpgradeCopies } from './privacy/upgradeCopies.ts';
import { createGateway } from './security/gateway.ts';
import { createApprovals } from './supervision/approvals.ts';
import { createControl, NOTHING_TO_STOP } from './supervision/control.ts';
import type { PauseStore } from './supervision/pauseFile.ts';
import { createSearch } from './search/search.ts';
import { createSecurityCenter } from './securityCenter/securityCenter.ts';
import { setPatience, type Storage } from './storage/database.ts';
import { createTasks } from './tasks/tasks.ts';

/** Milliseconds until open pages know that the audit log has grown. */
const TELL_AFTER = 1_000;

export interface OfficeOptions
  extends
    Pick<AppOptions, 'auth' | 'roster' | 'trustedOrigins'>,
    Pick<EventsOptions, 'checkInterval' | 'abandonedAfter'> {
  ai: Pick<
    Ai,
    | 'status'
    | 'generate'
    | 'queue'
    | 'onQueueChange'
    | 'pause'
    | 'stops'
    | 'resume'
    | 'settings'
    | 'choose'
    | 'list'
  >;
  /** Where the choice of models is kept. Without it, only in memory. */
  aiSettings?: SettingsStore;
  pauseStore: PauseStore;
  storage: Storage;
  audit: Audit;
  /** The contents of the files. */
  vault: Vault;
  /** Something stored is not used or not saved, and why. */
  onTaskProblem?: (problem: string) => void;
  onMeetingProblem?: (problem: string) => void;
  onFileProblem?: (problem: string) => void;
  onFigureProblem?: (problem: string) => void;
  onMemoryProblem?: (problem: string) => void;
  onChatProblem?: (problem: string) => void;
  onBackupProblem?: (problem: string) => void;
  onApprovalProblem?: (problem: string) => void;
  /** Where backups go. Without it there are none. */
  backups?: BackupPlace;
  /** Milliseconds for which the end of a request is shown. */
  showOutcome?: number;
}

/** The API and its live events, without starting them. */
export function createOfficeServer(options: OfficeOptions) {
  const { audit, auth, pauseStore, roster, storage } = options;
  const figures = createFigures({
    storage,
    roster,
    onChange: () => {
      live.publish({ type: 'figures' });
    },
    onProblem: options.onFigureProblem,
  });
  // The only way to the AI from here on, so every request is counted.
  const ai = {
    ...options.ai,
    generate: figures.measure(options.ai.generate),
  };
  const live = createLive(() => ({
    control: control.state(),
    queue: ai.queue(),
    states: presence.current(),
    approvals: approvals.pending(),
  }));
  const models = createModelSettings({
    ai: options.ai,
    store:
      options.aiSettings ??
      createSettingsMemory(JSON.stringify(options.ai.settings())),
    isEmployee: (agentId) => roster.find(agentId) !== undefined,
    onChange: () => {
      live.publish({ type: 'ai' });
      audit.record({ type: 'models-changed' });
    },
  });
  const gateway = createGateway({
    team: roster.team,
    policy: { get: roster.grantsOf },
  });
  const approvals = createApprovals({
    storage,
    gateway,
    audit,
    isPaused: () => control.state().paused,
    isSessionOpen: auth.isOpen,
    taskOf: (taskId) => tasks.find(taskId),
    fileOf: (fileId) => files.identityOf(fileId),
    onlyNeedsApproval: ({ agentId, taskId: workId }, fileId) =>
      reader.onlyNeedsApproval({ agentId, workId }, fileId),
    onChange: (pending) => {
      live.publish({ type: 'approvals', approvals: pending });
    },
    onEvent: ({ agentId, test }, event) => {
      live.add({ agentId, event, test });
    },
    onTaskEvent: (taskId, event, reason) => {
      tasks.followApproval(taskId, event, reason);
    },
    onProblem: options.onApprovalProblem,
  });
  const control = createControl({
    ai,
    // Backups go on, because they only add something.
    deletion: {
      halt: () => cleanup?.retention.halt(),
      stops: () => cleanup?.retention.stops() ?? NOTHING_TO_STOP,
    },
    parts: {
      approvals: () => approvals.withdrawAll('paused'),
      tasks: () => tasks.hold(),
      meetings: () => meetings.hold(),
    },
    auth,
    store: pauseStore,
    live,
    audit,
    hurry: (isUrgent) => {
      setPatience(storage.database, !isUrgent);
    },
  });
  const files = createFiles({
    storage,
    vault: options.vault,
    roster,
    live,
    onProblem: options.onFileProblem,
  });
  const reader = createReading({
    files,
    gateway,
    mayUseMemories: (agentId, ids) => memories.mayUseAll(agentId, ids),
    audit,
  });
  const memories = createMemories({
    storage,
    ai,
    roster,
    live,
    wordsOf: ({ agentId, source }) =>
      source.type === 'conversation'
        ? conversations.questionsIn(source.conversationId, agentId)
        : tasks.wordsOf(source.taskId, agentId),
    onProblem: options.onMemoryProblem,
  });
  const tasks = createTasks({
    storage,
    ai,
    roster,
    gateway,
    audit,
    live,
    memories,
    reader,
    approvals,
    isPaused: () => control.state().paused,
    onProblem: options.onTaskProblem,
  });
  const meetings = createMeetings({
    storage,
    ai,
    roster,
    gateway,
    audit,
    live,
    memories,
    tasks,
    isPaused: () => control.state().paused,
    onProblem: options.onMeetingProblem,
  });
  const backups =
    options.backups &&
    createBackups({
      ...options.backups,
      storage,
      live,
      audit,
      isSetUp: () => !auth.needsSetup(),
      ...(options.onBackupProblem && { onProblem: options.onBackupProblem }),
    });
  const presence = createPresence({
    hasQueuedTask: tasks.hasQueued,
    room: () => meetings.inRoom(),
    queue: ai.queue,
    isPaused: () => control.state().paused,
    onChange: (states) => {
      live.publish({ type: 'states', states });
    },
    ...(options.showOutcome !== undefined && {
      showOutcome: options.showOutcome,
      showError: options.showOutcome,
    }),
  });
  live.subscribe((event) => {
    presence.follow(event);
  });
  // Whatever was taken away counts at once, also for what is running.
  live.subscribe(({ type }) => {
    if (type !== 'permissions' && type !== 'memories' && type !== 'files') {
      return;
    }
    for (const check of [
      () => {
        conversations.revalidate();
      },
      () => {
        tasks.revalidate();
      },
      () => {
        meetings.revalidate();
      },
      approvals.recheck,
    ]) {
      // One that can't be saved must not keep the others running.
      try {
        check();
      } catch {
        console.error('Work that had to stop could not be saved');
      }
    }
  });
  // An approval is for a task as the CEO has seen it.
  live.subscribe((event) => {
    if (event.type === 'task') approvals.followTask(event.task.id);
  });
  roster.onPermissionsChange(() => {
    live.publish({ type: 'permissions' });
  });
  roster.onProfileChange(() => {
    live.publish({ type: 'agents' });
  });
  ai.onQueueChange((queue) => {
    live.publish({ type: 'queue', queue });
    control.follow();
  });
  const conversations = createConversations({
    storage,
    ai,
    roster,
    live,
    memories,
    reader,
    audit,
    onProblem: options.onChatProblem,
  });
  const search = createSearch({ conversations, tasks, files });
  const security = createSecurityCenter({
    audit,
    approvals,
    roster,
    backups,
    isPaused: () => control.state().paused,
  });
  const privacy = createPrivacy({ storage, audit });
  const deletion = createDeletion({ storage, audit, files, live });
  const cleanup = options.backups &&
    backups && {
      retention: createRetention({
        base: options.backups.base,
        storage,
        audit,
        deletion,
        conversations,
        backups,
        live,
        isPaused: () => control.state().paused,
        isSetUp: () => !auth.needsSetup(),
        onHalted: control.follow,
        onProblem: options.onBackupProblem,
      }),
      copies: createUpgradeCopies({
        folder: join(options.backups.base, 'database'),
        cipher: storage.cipher,
        audit,
      }),
    };
  // Many entries at once are one message, and a page then asks once.
  let told: ReturnType<typeof setTimeout> | undefined;
  audit.onChange(() => {
    told ??= setTimeout(() => {
      told = undefined;
      live.publish({ type: 'security' });
    }, TELL_AFTER).unref();
  });
  auth.onSignOut(() => {
    // They are saved. Only the answers end.
    conversations.stopAll();
    memories.forgetSuggestions();
    meetings.stopProposals();
    approvals.withdrawAll('signed_out');
    presence.clear();
  });
  const server = createServer(
    createApp({
      ...options,
      models,
      conversations,
      tasks,
      files,
      memories,
      meetings,
      search,
      security,
      privacy,
      deletion,
      backups,
      cleanup,
      figures,
      control,
      approvals,
    }),
  );
  const events = attachEvents(server, {
    ...options,
    live,
    // Tasks and meetings go on, because their results are saved.
    onAbandoned: () => {
      conversations.stopAll();
      memories.stopAll();
      meetings.stopProposals();
    },
  });
  // Not before: listening proves that no other backend is running.
  server.once('listening', () => {
    audit.start();
    const held = { approvals: approvals.start() };
    files.start();
    figures.start();
    conversations.start();
    control.start({
      ...held,
      tasks: tasks.start(),
      meetings: meetings.start(),
    });
    backups?.start();
    cleanup?.retention.start();
  });
  return {
    server,
    /** Resolves when nothing uses the database any more. */
    async settled() {
      await Promise.all([backups?.stop(), conversations.settled()]);
    },
    close: () => {
      control.stop();
      cleanup?.retention.stop();
      void backups?.stop();
      // Otherwise the backend would run until the last answer is written.
      conversations.close();
      memories.stopAll();
      tasks.stop();
      meetings.stop();
      figures.stop();
      events.close();
      approvals.stop();
      audit.stop();
      clearTimeout(told);
      server.close();
      server.closeIdleConnections();
      // Connections that don't end by themselves must not block the exit.
      setTimeout(() => {
        server.closeAllConnections();
      }, 1000).unref();
    },
  };
}
