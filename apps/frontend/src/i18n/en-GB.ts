/** All interface text. The other languages must have exactly the same keys. */
export const enGB = {
  you: 'you',
  planned: 'Planned',
  notAvailable: 'Not available yet',
  demo: 'Demo',
  skipToContent: 'Skip to content',

  navigation: {
    label: 'Main',
    office: 'Office View',
    dashboard: 'CEO Dashboard',
    team: 'Team',
    tasks: 'Task Manager',
    conversations: 'Conversations',
    meetings: 'Meetings',
    calendar: 'Calendar',
    recruitment: 'Recruitment',
    files: 'Files',
    reports: 'Reports',
    build: 'Build Mode',
    security: 'Security',
    settings: 'Settings',
    collapse: 'Collapse',
    collapseSidebar: 'Collapse sidebar',
    expandSidebar: 'Expand sidebar',
  },

  topBar: {
    search: 'Search',
    searchHint: 'Search people, tasks, conversations and files',
  },

  search: {
    results: 'Search results',
    searching: 'Searching…',
    nothing: 'Nothing found. Try other words.',
    failed: 'The backend did not answer. Try again.',
    more: 'There is more. Add a word to see less.',
    kinds: {
      person: 'People',
      task: 'Tasks',
      conversation: 'Conversations',
      file: 'Files',
    },
  },

  conversations: {
    title: 'Conversations',
    search: 'Search conversations',
    choose: 'Conversation to show',
    create: 'New conversation',
    untitled: 'Untitled conversation',
    details: 'Name and project',
    name: 'Name',
    nameHint: 'The first message is used if this is empty',
    context: 'Project context',
    contextHelp: (most: string) =>
      `Background that the employee gets with every message, only in this conversation. Up to ${most} characters. No passwords.`,
    hasContext: 'With project context',
    save: 'Save',
    archive: 'Archive',
    unarchive: 'Take out of the archive',
    archiveHelp:
      'Archived conversations are kept, but you can’t write in them.',
    archived: 'Archived',
    archivedShort: 'archived',
    archivedNote: 'This conversation is archived.',
    none: 'No conversations yet. Write to an employee to start one.',
    noneArchived: 'No archived conversations.',
    shown: (shown: string, all: string) => `Shown: ${shown} of ${all}`,
    removeAll: 'Delete all…',
    removeAllTitle: 'Delete all conversations?',
    removeAllHelp: (count: string) =>
      `All conversations (${count}) are deleted for good, also the archived ones. This cannot be undone.`,
    backupHelp:
      'Memories that you confirmed stay. Earlier backups still contain the conversations until those backups are deleted.',
    confirmRemoveAll: 'Yes, delete all',
    failures: {
      signed_out: 'You are signed out.',
      unreachable: 'The backend did not answer. It is checked again.',
      already_answering: 'An answer is being written. Stop it or wait for it.',
      paused: 'The office is paused. Resume it to send messages.',
      archived: 'This conversation is archived.',
      outdated: 'It was changed in another window. Close this and try again.',
      secret:
        'This looks like a password or key. Remove it: employees must not get any.',
      storage_full: 'There are too many conversations. Delete some first.',
      file_refused:
        'This employee may not read an attached file now, or it was deleted. Remove it.',
      file_unusable:
        'An attached file is damaged, or nothing in it can be used. Remove it.',
    },
  },

  backend: {
    checking: 'Checking backend…',
    connected: 'Backend connected',
    unavailable: 'Backend unavailable',
  },

  signIn: {
    forgotten:
      'Forgotten your password? In a terminal in the project folder, run:',
    title: 'Sign in',
    password: 'Password',
    show: 'Show password',
    submit: 'Sign in',
    busy: 'Checking…',
    unreachableHelp:
      'Start the backend with npm run dev. This page continues by itself.',
    setupTitle: 'Choose your password',
    setupHelp:
      'Only you, the CEO, can sign in. The terminal where the backend runs shows a one-time setup code.',
    setupCode: 'Setup code from the terminal',
    newPassword: 'New password',
    repeatPassword: 'Repeat the password',
    passwordRule: (least: string, good: string) =>
      `At least ${least} characters, better ${good} or more. A phrase of several words works well.`,
    passwordProblems: {
      too_short: () => 'Still too short.',
      too_long: (most: string) => `Too long. At most ${most} characters.`,
      guessable: () =>
        'Too easy to guess: a common word, name, date or sequence. Add other words.',
    },
    passwordShort: (good: string) =>
      `Allowed. ${good} characters or more are safer.`,
    passwordFine: 'The length is good.',
    different: 'The passwords are not the same.',
    setupSubmit: 'Save and sign in',
    wait: (minutes: string, one: boolean) =>
      `Too many attempts. Try again in ${minutes} ${one ? 'minute' : 'minutes'}.`,
    errors: {
      invalid_password: 'The password is not correct.',
      invalid_setup_code: 'The setup code is not correct.',
      weak_password:
        'This password is too short, too long or too easy to guess.',
      password_unchanged: 'This is already your password. Choose another one.',
      outdated: 'The password has changed meanwhile. Try again.',
      forbidden_origin:
        'The backend refused this address. Open http://127.0.0.1:5173.',
      unreachable: 'The backend did not answer. Try again.',
      other: 'Something went wrong. Try again.',
    },
  },

  indicators: {
    label: 'Company overview',
    team: 'Team',
    teamSize: (employees: string) => `${employees} employees and the CEO`,
    activeAgents: 'Active agents',
    working: 'Working',
    available: 'Available',
    inProgress: 'In progress',
    completed: 'Completed',
    approvals: 'Approvals',
    aiUsage: 'AI usage',
    system: 'System',
  },

  panels: {
    resize: 'Drag to resize. Double-click to reset.',
    directory: {
      title: 'Employees',
      collapse: 'Collapse employees',
      expand: 'Expand employees',
      size: 'Width of employees',
    },
    profile: {
      title: 'Employee profile',
      collapse: 'Collapse employee profile',
      expand: 'Expand employee profile',
      size: 'Width of employee profile',
    },
    activity: {
      title: 'Activity',
      collapse: 'Collapse activity',
      expand: 'Expand activity',
      size: 'Height of activity',
    },
  },

  people: {
    leadership: 'Leadership',
    search: 'Search employees',
    searchHint: 'Search employees…',
    found: (count: string) => `${count} found`,
    nobodyFound: 'Nobody matches this search.',
    selected: (name: string, role: string) => `Selected: ${name}, ${role}`,
  },

  profile: {
    empty: 'Select someone in the list or in the office to see their profile.',
    ceoHelp:
      'You control this character: click the floor, or use W, A, S, D or the arrow keys in the 3D view.',
    responsibilities: 'Responsibilities',
    aiActivity: 'AI activity',
    availability: 'Availability',
    currentActivity: 'Current activity',
    currentTasks: 'Current tasks',
    recentActivity: 'Recent activity',
    aiModel: 'AI model',
    actions: 'Actions',
    startConversation: 'Start conversation',
    assignTask: 'Assign task',
    taskHistory: 'Task history',
    locate: 'Locate employee',
    stopFollowing: 'Stop following',
    performance: 'Performance',
  },

  /** What the CEO can change about an employee. */
  employee: {
    titleOf: (name: string) => `Settings of ${name}`,
    action: 'Employee settings',
    parts: 'Parts of the employee settings',
    loading: 'Loading…',
    saved: 'Saved.',
    reload: 'Load again',
    failures: {
      signed_out: 'Your session has ended. Sign in again.',
      unreachable: 'The backend did not confirm this. Try again.',
      outdated:
        'This has changed meanwhile, so nothing was saved. Load it again.',
      secret: 'This looks like a password or key, so it was not saved.',
      invalid: 'This can’t be saved like this. Check the texts.',
      not_confirmed:
        'The permissions have changed meanwhile, so nothing was given. Load them again.',
      model_unavailable:
        'This model is not installed, or its provider does not answer. Nothing was changed.',
      not_available: 'This is not possible at the moment. Nothing was changed.',
    },
    profile: {
      title: 'Profile',
      fixed: 'Name, role, department and appearance stay as they are.',
      personality: 'Personality',
      personalityHelp: 'How this employee writes, in a few words.',
      english: 'Responsibilities in English',
      portuguese: 'Responsibilities in Portuguese',
      limits: (lines: string, characters: string) =>
        `One on each line, at most ${lines} with ${characters} characters each.`,
      languagesHelp:
        'The AI reads the English ones. If one language is empty, the other one is used.',
      language: 'Language of answers',
      languages: {
        auto: 'Same as my message',
        'en-GB': 'English, if my message leaves it open',
        'pt-BR': 'Portuguese, if my message leaves it open',
      },
      problems: {
        many: 'There are too many lines.',
        long: 'One of the lines is too long.',
        together: 'All lines together are too long. Write them more briefly.',
        twice: 'One line is there twice.',
        none: 'At least one responsibility is needed.',
      },
      history: 'Profile history',
      version: (number: string) => `Version ${number}`,
      current: 'current',
      restoredFrom: (number: string) => `brought back from version ${number}`,
      restore: 'Bring back',
      restoreHelp: 'This becomes a new version. The current one is kept.',
      confirmRestore: 'Yes, bring back',
    },
    permissions: {
      title: 'Permissions',
      help: 'A change counts at once, also for work that is already running. Whatever is not allowed is denied.',
      limits:
        'Your private files, passwords and this page are out of reach for every employee. Running code is switched off for everybody.',
      filesHelp:
        'This only allows it. An employee reads a file when you attach it to a task or a message.',
      notBuilt:
        'The office can’t do this yet. It can be taken away, but not given back here for now.',
      damaged:
        'The stored permissions are damaged, so this employee has none. Choose them again and save.',
      tools: {
        'task.create': 'Give work to a department',
        'file.read': 'Read files',
        'file.delete': 'Delete files',
        'code.edit': 'Change code',
        'tests.run': 'Run tests',
        'repository.publish': 'Publish code',
        'web.research': 'Research on the internet',
        'email.send': 'Send emails',
      } as Readonly<Record<string, string>>,
      scopes: {
        'own-workspace': 'Own workspace',
        'public-web': 'Public websites',
        'external-email': 'People outside the office',
      } as Readonly<Record<string, string>>,
      levels: {
        denied: 'Not allowed',
        approval: 'Ask me each time',
        allowed: 'Allowed',
      },
      review: 'Check and confirm…',
      confirmTitle: (name: string) => `Give ${name} more permissions?`,
      confirmHelp:
        'This counts at once, and until you take it away. Only what is listed here is added.',
      confirm: 'Yes, give these permissions',
    },
    models: {
      title: 'AI model',
      help: 'Only models that are already on this computer can be chosen. Nothing is downloaded, and no model is ever replaced by another one on its own.',
      employee: 'Model of this employee',
      officeDefault: 'Model for the whole office',
      office: (model: string) => `Same as the office (${model})`,
      byActivity: 'Another model for some work',
      usual: (model: string) => `Same as usual (${model})`,
      activities: {
        conversation: 'Conversations',
        task: 'Tasks',
        plan: 'Dividing a task among the team',
        report: 'Final reports',
        meeting: 'Meetings',
        memory: 'Suggesting memories',
      },
      order:
        'The model of a single task comes first, then the one for the kind of work, then the one of the employee, then the one of the office. Requests that already wait keep theirs.',
      forTask: 'AI model (optional)',
      missing: (model: string) => `${model} (not installed)`,
      notListed: 'The installed models can’t be listed at the moment.',
      settingsProblems: {
        damaged:
          'The file with the AI settings has a mistake. Correct it and restart the office.',
        changed_outside:
          'The file with the AI settings was edited. Restart the office before you change something here.',
      },
      usedBy: (provider: string, model: string) => `${model} from ${provider}`,
      unknown: 'AI model not recorded',
    },
  },

  chat: {
    views: 'Employee panel',
    profile: 'Profile',
    conversation: 'Conversation',
    list: (name: string) => `Conversation with ${name}`,
    empty: (name: string) => `Write to ${name} to start a conversation.`,
    kept: 'Messages are saved encrypted on this computer until you delete them, or until they are older than you allow in Privacy.',
    earlier: 'Show earlier messages',
    elsewhere: (name: string) =>
      `${name} is answering in another conversation. You can write when that is finished.`,
    interrupted: 'The office stopped before the answer was finished.',
    outdated:
      'There is something newer in this conversation. Read it, and send your message again if it still fits.',
    practice: 'Languages to practise:',
    practise: (language: string) =>
      `Let's practise ${language}. I am a beginner.`,
    message: (name: string) => `Message to ${name}`,
    keys: 'Enter sends. Shift + Enter starts a new line.',
    send: 'Send message',
    stop: 'Stop answer',
    cancelRequest: 'Cancel request',
    reading: (name: string) => `${name} is reading your message…`,
    writing: (name: string) => `${name} is writing…`,
    answered: (name: string) => `${name} has answered.`,
    readFrom: (name: string) => `${name} no longer sees the messages above.`,
    remove: 'Delete conversation',
    confirmRemove: 'Yes, delete',
    tryAgain: 'Try again',
    local: 'on this computer',
    remote: 'outside this computer',
    simulated: 'invented test answers',
    disclaimer:
      'AI can make mistakes, including with facts, numbers and languages. Check anything important.',
    cutOff: 'The answer reached its length limit. Ask to continue.',
    unavailable: (service: string) =>
      `${service} does not answer. Check that it is running.`,
    inMeeting: (name: string) =>
      `${name} takes part in a meeting. You can write after their contribution.`,
    onTask: (name: string) =>
      `${name} is working on a task. You can write when it is finished.`,
    problems: {
      access_revoked:
        'Stopped, because something it used was taken away from this employee. Ask again.',
      busy: 'This employee is still busy with another request.',
      cancelled: 'Stopped.',
      cloud_model: 'This model runs in the cloud, which is not allowed.',
      disabled: 'AI is switched off in the settings file.',
      failed: 'The answer was interrupted or could not be read.',
      local_only:
        'Files may only be used with a model on this computer, so nothing was sent.',
      model_missing: 'The chosen AI model is not installed.',
      paused: 'Stopped by the emergency pause.',
      file_revoked:
        'Not answered, because an attached file was deleted or this employee may not read it any more.',
      file_unusable:
        'Not answered, because an attached file is damaged or nothing in it can be used.',
      timeout: 'The answer took too long and was stopped.',
      queue_full: 'Too many requests are waiting. Try again later.',
      too_long: 'This is too long for the model. Shorten your message.',
    },
  },

  /** Requests to the AI. The backend runs them in this order. */
  queue: {
    title: 'AI queue',
    waiting: (position: string) => `Waiting, number ${position} in line`,
    reading: 'Reading the message…',
    writing: 'Writing…',
    inLine: 'Waiting in line…',
    nothing: 'No request now',
    cancel: (name: string) => `Cancel the request to ${name}`,
    cancelAll: 'Cancel all',
    task: 'Task',
    cancelTask: (name: string) => `Cancel the task of ${name}`,
    stopMeeting: (name: string) => `Pause the meeting (${name})`,
    tasksLater: (count: string) => `Tasks waiting: ${count}`,
    failed: 'The backend did not answer. Try again.',
    unavailable: 'The AI service does not answer.',
    workingHelp: 'Employees who are being answered by the AI now',
    activeHelp: 'Employees with a request, waiting or being answered',
    availableHelp: 'Employees who are free for a request',
  },

  /** The CEO's controls: the emergency pause and approvals. */
  supervision: {
    pause: 'Emergency pause',
    pauseShort: 'Pause',
    pauseHelp: 'Emergency pause: stops all AI work at once',
    paused: 'Paused',
    running: 'Running',
    runningHelp: 'The AI may work when you ask it to',
    pausedHelp: 'The office is paused. No AI work can start until you resume.',
    chatPaused: 'The office is paused. Resume it to send messages.',
    resume: 'Paused. Resume…',
    resumeTitle: 'Resume the office?',
    pausedSince: (time: string) => `Paused since ${time}.`,
    resumeHelp:
      'Employees can answer again. Requests that were stopped do not start again by themselves.',
    confirmResume: 'Yes, resume',
    unconfirmed: 'Not everything has certainly stopped. See Security.',
    stop: {
      title: 'Emergency stop',
      help: 'The pause stops all of this at once. Backups go on, because they only add something. What has already ended is not undone.',
      everywhere: 'Pause and sign out everywhere…',
      everywhereNow: 'Sign out everywhere…',
      everywhereTitle: 'Pause and sign out everywhere?',
      everywhereHelp:
        'Everything stops, and every browser is signed out, also this one. To go on, you sign in with your password and resume the office.',
      confirmEverywhere: 'Yes, pause and sign out',
      terminal:
        'If this page doesn’t answer, run this in your own terminal, in the project folder:',
      report: 'What the pause has stopped',
      waiting: 'Everything is being told to stop…',
      columns: ['What', 'Result', 'Ended', 'Still ending'],
      parts: {
        ai: 'Requests to the AI',
        deletion: 'Automatic deletion',
        approvals: 'Approvals',
        tasks: 'Tasks',
        meetings: 'Meetings',
        sessions: 'Sessions',
        state: 'Kept after a restart',
      },
      results: {
        stopped: 'Stopped',
        saved: 'Saved',
        pending: 'Still ending',
        unconfirmed: 'Not confirmed',
      },
      unconfirmed: {
        ai: 'The model did not end in time, so it may still be working. Its answer is not used. To be sure, quit Ollama.',
        deletion:
          'A deletion did not end normally. Check the audit log for what was deleted.',
        approvals:
          'This could not be saved yet, and is tried again. Until then no approval can be used.',
        tasks:
          'This could not be saved yet, and is tried again. Until then no task can start, and the office can’t be resumed.',
        meetings:
          'This could not be saved yet, and is tried again. Until then no meeting goes on, and the office can’t be resumed.',
        sessions:
          'This could not be saved yet, and is tried again. Until then nobody is signed in.',
        state:
          'The pause could not be saved, and is tried again. Don’t restart the office until this is solved. Is the disk full?',
      },
    },
    approvals: 'Requests that wait for your approval',
    waiting: (count: string) =>
      `Requests that wait for your approval: ${count}`,
    bell: (approvals: string, unread: string) =>
      `Notifications, ${approvals} to approve, ${unread} unread`,
    test: 'Test',
    approve: 'Approve…',
    deny: 'Deny',
    approveTitle: 'Approve exactly this?',
    approveHelp:
      'Your decision counts once and only for these details. External actions are still switched off, so nothing is sent or changed.',
    approveFileHelp:
      'The employee reads exactly this version once, for one attempt at this task. A new attempt asks again. The AI model on this computer gets the text, and the result can repeat it.',
    forTask: 'For the task',
    confirmApprove: 'Yes, approve once',
    expires: (time: string) => `Expires at ${time}`,
    tryApproval: 'Try an approval',
    tryApprovalHelp: 'Creates a test request. Nothing is sent.',
    tools: {
      'email.send': 'Send an email',
      'file.delete': 'Delete a file',
      'file.read': 'Read a protected file',
      'repository.publish': 'Publish code',
    } as Readonly<Record<string, string>>,
    fields: {
      to: 'To',
      subject: 'Subject',
      body: 'Text',
      area: 'Area',
      path: 'File',
      repository: 'Repository',
      commit: 'Version',
    } as Readonly<Record<string, string>>,
    problems: {
      signed_out: 'Your session has ended. Sign in again.',
      unreachable:
        'The backend did not confirm this. Check the status and try again.',
      outdated: 'This has changed meanwhile. Check it again.',
      paused: 'The office is paused.',
      unconfirmed:
        'The office stays paused, because it could not save yet that everything has stopped. Try again in a moment.',
    },
  },

  security: {
    title: 'Security',
    parts: 'Parts of the Security Center',
    views: {
      overview: 'Overview',
      approvals: 'Approvals',
      log: 'Audit log',
      alerts: 'Alerts',
      privacy: 'Privacy',
    },
    loading: 'Loading…',
    checkedAt: (time: string) => `Checked at ${time}`,
    checkAgain: 'Check again',
    notCurrentTitle: 'This may be out of date.',
    notCurrent: 'The backend did not answer, so nothing here is confirmed now.',
    failures: {
      signed_out: 'Your session has ended. Sign in again.',
      unreachable: 'The backend did not answer. Try again.',
      outdated: 'This has changed meanwhile. Load it again.',
      not_saved: 'This could not be saved, so nothing was changed. Try again.',
    },
    newest: 'Newest entries',
    newer: 'Newer',
    older: 'Older',
    pages: 'Pages',
    unknown: 'Could not be checked',
    status: {
      title: 'Status now',
      attention: (count: string) => `Needs attention: ${count}`,
      attentionHelp:
        'Something is not in order, or alerts wait for your review.',
      showAlerts: 'Show alerts',
      audit: 'Audit log',
      auditIntact: 'Complete',
      auditDamaged: 'Damaged',
      auditNotSaving: 'Not saving',
      auditEntries: (count: string, since: string) =>
        `${count} entries since ${since}. Every seal was checked.`,
      auditDamage: (changed: string, missing: string, foreign: string) =>
        `Changed: ${changed} · Missing: ${missing} · Foreign: ${foreign}`,
      permissions: 'Permissions',
      permissionsIntact: 'Unchanged from outside',
      permissionsDamaged: (count: string) => `Damaged: ${count}`,
      permissionsHelp: (count: string) =>
        `The stored permissions of ${count} employees were checked.`,
      office: 'Office',
      running: 'Running',
      paused: 'Paused',
      runningHelp: 'The AI may work when you ask it to.',
      pausedHelp: 'No AI work can start until you resume.',
      pending: 'Waiting for your approval',
      execution: 'Running code',
      executionOff: 'Switched off',
      executionOn: 'Switched on',
      executionOffHelp: 'No employee can run code on this Mac.',
      executionOnHelp: 'Employees may run tests with your approval.',
      recovery: 'Recovery key',
      recoveryYes: 'Set up',
      recoveryNo: 'Missing',
      recoveryNoHelp: 'Without one, everything opens only on this Mac.',
      keyChecked: (time: string) => `Last checked with success: ${time}`,
      keyUnchecked:
        'Not checked in the last 90 days. In your own terminal, run: npm run check-recovery-key',
      restoreTest: 'Last successful test restore',
      restoreTestNone: 'None in the last 90 days',
      restoreTestNoneHelp:
        'In Settings, open a backup and choose “Test restore”.',
      restoreTestHelp:
        'A backup was restored completely in a folder of its own, which was then deleted.',
      backup: 'Last successful backup',
      backupNone: 'None yet',
      backupFailing: 'The latest attempt failed.',
    },
    events: {
      title: 'Recent security events',
      showAll: 'Open the audit log',
      none: 'No entries yet.',
    },
    guide: {
      title: 'If something goes wrong',
      help: 'The terminal commands are for your own terminal, in the project folder. Never type your recovery key into a web page, a chat or an email. The same guide is in docs/RECOVERY.md, for when the office doesn’t start.',
      cases: [
        {
          title: 'Everything must stop now',
          steps: [
            'Press “Pause” at the top. If someone else may be signed in, choose “Pause and sign out everywhere” above.',
            'If the page doesn’t answer, run: npm run pause-office. It needs no password, and says whether the office has confirmed it.',
            'If that is not confirmed, press Control-C in the terminal where the office runs. It stays paused when it starts again.',
            'Look at what was stopped before you resume. Nothing starts again by itself.',
          ],
        },
        {
          title: 'I forgot my password',
          steps: [
            'Run: npm run reset-password. All data stays, and everyone is signed out.',
            'Open the office. It asks for a setup code, which is in the terminal where the office runs.',
            'Choose a new password.',
          ],
        },
        {
          title: 'The office doesn’t start, because the database is damaged',
          steps: [
            'Stop the office. Don’t delete anything in its data folder.',
            'Run: npm run restore-backup, and choose the newest backup. It is checked completely before anything is replaced.',
            'Data that can’t be opened is kept in a folder “replaced-…”.',
            'Start the office and sign in with the password from the time of the backup.',
          ],
        },
        {
          title: 'An upgrade of the office failed',
          steps: [
            'Stop the office and read the message in the terminal. A failed upgrade is undone, so your data is as before.',
            'If the disk is full, make space and start again.',
            'Otherwise go back to the earlier version of the program and start that one.',
            'If the upgrade was finished but you want to go back: run npm run restore-copy with the office stopped, and then start the earlier version. What you did since the upgrade is then missing.',
          ],
        },
        {
          title: 'I lost my recovery key',
          steps: [
            'While the office still starts on this Mac, nothing is lost. Run: npm run recovery-key. It asks for your password and makes a new key.',
            'Then make a new backup in Settings. Earlier backups still need the earlier key on another Mac.',
            'Run: npm run check-recovery-key.',
            'If the key in the Keychain is lost too, nobody can open the data any more, also not the backups.',
          ],
        },
        {
          title: 'I have a new Mac',
          steps: [
            'On the old Mac: run npm run check-recovery-key, make a new backup, and test it in Settings.',
            'Copy the folder of the backup to an external disk. Bring the recovery key separately, not on the same disk.',
            'On the new Mac: install the office, but don’t start it yet. Run: npm run restore-backup, and give the path of that folder and your recovery key.',
            'Start the office and sign in with the password from the time of the backup. AI models are not in a backup, so install them again.',
            'Compare your tasks, files and memories before you delete anything on the old Mac. From then on, use only one of the two.',
          ],
        },
      ],
      afterwards:
        'After every restore, automatic deletion is off until you turn it on again in Privacy, and the audit log goes on.',
    },
    approvals: {
      waiting: 'Waiting for you',
      none: 'Nothing waits for your approval.',
      approved: (title: string) => `You approved this once: ${title}`,
      denied: (title: string) => `You denied this: ${title}`,
      history: 'History',
      historyHelp:
        'Kept for 90 days. The details of a request are erased when it is over.',
      noHistory: 'No request was decided yet.',
      requested: 'Requested',
      request: 'Request',
      state: 'State',
      ended: 'Decided or ended',
      result: 'Attempt',
      states: {
        approved: 'Approved, not used yet',
        denied: 'Denied',
        expired: 'Expired',
        withdrawn: 'Withdrawn',
        consumed: 'Approved and used',
      },
      results: {
        succeeded: 'Succeeded',
        failed: 'Failed',
        unknown: 'Unknown, it was interrupted',
      },
      running: 'Not finished',
    },
    log: {
      help: 'What was decided and refused in the last 90 days. It never holds passwords, messages, file names or file contents.',
      filters: 'Filter the audit log',
      everyone: 'Everyone',
      category: 'Category',
      allCategories: 'All categories',
      outcome: 'Outcome',
      allOutcomes: 'All outcomes',
      from: 'From',
      to: 'To',
      wrongDates: '“From” must not be after “To”.',
      clear: 'Clear filters',
      none: 'No entry fits these filters.',
      time: 'Time',
      event: 'Event',
      employee: 'Employee',
      details: 'Details',
    },
    alerts: {
      now: 'Needs action',
      nowHelp: 'These stay until the cause is solved.',
      nothingNow: 'Nothing needs action.',
      review: 'To review',
      reviewHelp: 'They stay in the audit log after you have reviewed them.',
      nothing: 'No alerts to review.',
      more: (shown: string, all: string) =>
        `The latest ${shown} of ${all} are shown.`,
      reviewed: 'Reviewed',
      open: 'Not reviewed',
      mark: 'Mark as reviewed',
      markAll: 'Mark all shown as reviewed',
      marked: 'Marked as reviewed.',
    },
    privacy: {
      title: 'What the office has stored',
      help: 'Everything stays on this Mac. Encrypted data can’t be read without the key in your Keychain. Numbers, times and links between entries stay readable, because the office needs them.',
      amount: 'Amount',
      oldest: 'Oldest entry',
      users: 'Who can use it',
      encrypted: 'Encrypted',
      change: 'Correct',
      remove: 'Delete',
      open: 'Open',
      kinds: {
        conversations: {
          name: 'Conversations',
          users:
            'You, and the employee you talked to. What they wrote can come from memories and files.',
          encrypted:
            'Titles, context and every message. Not who you talked to and when.',
          change:
            'The title and context. Sent messages can only be deleted with the conversation.',
          remove: 'In Conversations, one at a time.',
        },
        tasks: {
          name: 'Tasks and missions',
          users:
            'You and the employee with the task. In a mission, colleagues get the results they need.',
          encrypted:
            'Titles, descriptions, plans and results. Not who, when and the state.',
          change:
            'Tasks that are not running, completed or divided. Results stay as they are.',
          remove:
            'In Tasks, a mission always as a whole. Results you saved stay for you, unless you delete them too.',
        },
        meetings: {
          name: 'Meetings',
          users:
            'You and the participants. Tasks made from the minutes use them.',
          encrypted:
            'Title, purpose, agenda, what was said and the minutes. Not who and when.',
          change: 'Meetings that have not started.',
          remove: 'In Meetings, one at a time, with the tasks made from it.',
        },
        memories: {
          name: 'Memories',
          users: 'You, and the employees you chose for each memory.',
          encrypted: 'The text. Not who can use it and when it was made.',
          change: 'The text, the kind and who can use it.',
          remove: 'In Memories, one at a time.',
        },
        files: {
          name: 'Files',
          users:
            'You, and the employees with permission for the area. Protected areas need your approval each time.',
          encrypted: 'Name, folder and content. Not the size, type and area.',
          change: 'Name, folder and area. For other content, add a new file.',
          remove: 'In Files, one at a time.',
        },
        employees: {
          name: 'Employees and permissions',
          users: 'You. Each employee is given their own profile.',
          encrypted:
            'Personality, responsibilities and permissions. Not names, roles and departments.',
          change:
            'Profile and permissions. Earlier versions stay until you delete them.',
          remove:
            'Earlier versions of a profile, in Team. Employees and permissions can’t be deleted, but permissions can be taken away.',
        },
        approvals: {
          name: 'Requests for approval',
          users: 'Only you.',
          encrypted:
            'The details, which are erased when a request is over. Not who, what kind and when.',
          change: 'Not possible, so that the record can be trusted.',
          remove:
            'By itself, 90 days after the request is over, or with its task.',
        },
        audit: {
          name: 'Audit log',
          users: 'Only you.',
          encrypted: 'Everything except the number and time of an entry.',
          change: 'Not possible, so that the record can be trusted.',
          remove: 'By itself after 90 days.',
        },
        activity: {
          name: 'Requests to the AI',
          users: 'Only you, as numbers on the dashboard.',
          encrypted:
            'Nothing. It holds who, when, for what, which model and how long, and no text.',
          change: 'Not possible.',
          remove:
            'Only by age, with automatic deletion below. It also stays after you delete a conversation, task or meeting.',
        },
        settings: {
          name: 'Your name and settings',
          users: 'Only you.',
          encrypted: 'The settings and your logo. Not your name.',
          change: 'In Settings.',
          remove: 'Settings can be reset. This doesn’t change your password.',
        },
      },
      deletion: {
        title: 'What deleting means',
        places: [
          [
            'In the office',
            'What you delete is gone from the office at once and can’t be brought back. The office asks you first. Nothing is deleted by itself, except audit entries and finished requests after 90 days, old automatic backups, and what you choose under “Automatic deletion”.',
          ],
          [
            'In backups',
            'Earlier backups still hold it, encrypted. It is gone when those backups are deleted, in Settings. Restoring one brings it back.',
          ],
          [
            'In upgrade copies',
            'Before each upgrade the office kept an encrypted copy of its database. These copies can still hold it. You can delete the older ones below. At least the newest two stay.',
          ],
          [
            'Outside the office',
            'Files you saved, exports, Time Machine and copies on other disks are out of reach for the office. You have to delete them yourself.',
          ],
        ],
      },
      retention: {
        title: 'Automatic deletion',
        help: 'Delete old data by itself, once it is older than you choose. This is off until you turn it on. You always see first what would go at once.',
        on: 'On. Old data is deleted while the office runs.',
        off: 'Off. Nothing here is deleted by itself.',
        kinds: {
          conversations: 'Conversations without a new message',
          work: 'Finished tasks, missions and meetings',
          activity: 'Records of requests to the AI',
          backups: 'Backups of every kind, also those you made',
        },
        keep: 'Keep',
        days: (days: string) => `Delete after ${days} days`,
        protects: [
          'Work that is a draft, waiting or running is never deleted, and neither is a mission or meeting that it belongs to.',
          'Memories and files stay. A task, mission or meeting with a saved result stays too. You can delete it yourself.',
          'The newest three complete backups always stay. Before older ones go, the newest one is checked.',
          'Deleted work and records are missing from the figures on the dashboard, also under “All time”.',
          'After a restore, this is off until you turn it on again. The same happens if the office wasn’t used for more than 30 days or the clock was wrong.',
        ],
        check: 'See what would be deleted…',
        turnOff: 'Turn off',
        dialogTitle: 'Turn on automatic deletion?',
        dialogIntro:
          'Everything listed here is deleted at once. From then on, whatever becomes old enough is deleted without asking. This can’t be undone.',
        nothing: 'Nothing is old enough today.',
        conversations: 'Conversations',
        activity: (count: string) => `Records of requests to the AI: ${count}.`,
        kept: (count: string) =>
          `Old enough, but kept because of a saved result: ${count}.`,
        remain:
          'Newer backups and upgrade copies can still hold this data, encrypted. Restoring one brings it back.',
        confirm: 'Delete and turn on',
      },
      copies: {
        title: 'Copies from before upgrades',
        help: 'Only you can delete them, never the office by itself. At least the newest two that can be opened stay, so that you can go back. Databases that were put aside in the terminal are not touched.',
        check: 'See older copies…',
        dialogTitle: 'Delete older copies?',
        dialogIntro:
          'With these copies you can go back to an earlier version of the office. Afterwards, that is possible only with the ones that stay.',
        old: 'These would be deleted',
        kept: 'These stay',
        none: 'There is no older copy to delete.',
        unreadable: (count: string) =>
          `Copies that can’t be opened and are left alone: ${count}.`,
        confirm: 'Delete older copies',
        deleted: 'The older copies were deleted.',
      },
      exportTitle: 'Export your data',
      exportHelp:
        'You get one JSON file that opens in any text editor. Files are only listed in it. Save their content one by one in Files.',
      never:
        'Never included: your password, sessions, keys, sign-in data for other services, and details of open requests. The office keeps no copy. The audit log records only which kinds were exported and how many entries.',
      choose: 'What to export',
      chooseAll: 'Choose all',
      warningTitle: 'The file is not encrypted.',
      warning:
        'Everybody who gets it can read your private conversations, memories and results. Keep it in a safe place, don’t put it in a folder that is uploaded, and delete it when you no longer need it.',
      save: 'Save unencrypted file',
      preparing: 'Preparing your file…',
      saved: 'The file was given to your browser. Every text could be read.',
      savedDamaged: (count: string) =>
        `The file was given to your browser. Texts that could not be read: ${count}. They are empty and listed under “damaged” in the file.`,
      failures: {
        signed_out: 'Your session has ended. Sign in again.',
        unreachable: 'The backend did not answer. Try again.',
        not_saved: 'This did not work, so nothing was exported. Try again.',
        invalid_password: 'That is not your password.',
        too_many_attempts: 'Too many attempts. Wait a minute and try again.',
      },
      settingsTitle: 'Privacy',
      settingsHelp:
        'See what the office has stored, how to correct or delete it, and save a readable copy.',
      settingsOpen: 'Open privacy',
    },
    severities: {
      critical: 'Critical',
      warning: 'Warning',
      notice: 'Notice',
    },
    categories: {
      access: 'Sign-in and access',
      employees: 'Employees and permissions',
      work: 'Work and files',
      approvals: 'Approvals',
      office: 'Office',
      backups: 'Backups and recovery',
      audit: 'Audit log',
    },
    outcomes: {
      done: 'Done',
      refused: 'Refused',
      stopped: 'Stopped',
      failed: 'Failed',
      problem: 'Problem',
    },
    problems: {
      'audit-damaged':
        'The audit log was changed from outside, or entries are missing. This stays until the damaged part is 90 days old. If you don’t know the reason, check who can use this Mac.',
      'audit-unreadable':
        'The audit log can’t be read, so nothing is known about it.',
      'audit-not-saving':
        'New entries can’t be saved at the moment. The office tries again every minute. Check whether the disk is full.',
      'permissions-damaged':
        'The stored permissions were changed from outside. This employee has none until you save them again in the employee settings.',
      'permissions-unreadable': 'The permissions can’t be read.',
      'recovery-key-missing':
        'You have no recovery key. If this Mac is lost, your data and backups can’t be opened. In your own terminal, run: npm run recovery-key',
      'backups-unreadable': 'The backups can’t be checked at the moment.',
      'backup-missing': 'There is no successful backup yet.',
      'backup-failing': 'The latest attempt to make a backup failed.',
      'backup-old': 'The last successful backup is more than 14 days old.',
      'backup-only-here':
        'The last backup is from before your recovery key, so it opens only on this Mac. Make a new one.',
      'backup-folder-missing':
        'The folder for the second copy is not available. The copy follows when the disk is connected.',
    },
    kinds: {
      'audit-started': 'The audit log was started',
      'audit-damaged': 'Damage was found in the audit log',
      'audit-interrupted': 'Entries could not be saved for a while',
      'alerts-reviewed': 'You reviewed alerts',
      'password-set': 'The password was chosen',
      'password-changed': 'The password was changed',
      'password-reset': 'The password was reset in the terminal',
      'signed-in': 'Signed in',
      'signed-out': 'Signed out',
      'signed-out-everywhere': 'Signed out everywhere',
      'sign-in-refused': 'Sign-in refused',
      'password-refused': 'Password refused',
      'request-refused': 'Request to the office refused',
      'permissions-changed': 'Permissions changed',
      'permissions-refused': 'Change of permissions refused',
      'permissions-damaged': 'Permissions were changed from outside',
      'profile-changed': 'Profile changed',
      'models-changed': 'Choice of AI models changed',
      'tool-refused': 'Action of an employee refused',
      'work-stopped': 'Work was stopped',
      'file-read': 'A file was read',
      'approval-requested': 'Approval requested',
      'approval-approved': 'Approved',
      'approval-denied': 'Approval denied',
      'approval-expired': 'Approval expired',
      'approval-cancelled': 'Approval withdrawn',
      'approval-consumed': 'Approval used',
      'approval-finished': 'Approved attempt ended',
      'approvals-damaged': 'Requests were changed from outside',
      'clock-set-back': 'The clock was set back',
      'office-paused': 'Emergency pause',
      'office-paused-in-terminal': 'Emergency pause in the terminal',
      'stop-unconfirmed': 'The pause could not confirm that everything stopped',
      'office-resumed': 'Office resumed',
      'backup-created': 'Backup made',
      'backup-failed': 'Backup failed',
      'backup-refused': 'A backup can’t be used',
      'backup-deleted': 'Backup deleted',
      'backup-tested': 'Backup restored for a test',
      'backup-restored': 'Backup restored',
      'restore-failed': 'Restore failed',
      'copy-restored': 'An earlier copy was restored in the terminal',
      'recovery-key-changed': 'New recovery key in the terminal',
      'recovery-key-checked': 'Recovery key checked in the terminal',
      'recovery-key-refused': 'Wrong recovery key in the terminal',
      'keychain-renewed': 'New Keychain entry in the terminal',
      'data-exported': 'Data was exported',
      'data-deleted': 'Data was deleted for good',
      'retention-enabled': 'Automatic deletion was turned on',
      'retention-disabled': 'Automatic deletion was turned off',
      'copies-deleted': 'Older upgrade copies were deleted',
    },
    reasons: {
      access_revoked: 'A permission was taken away',
      file_revoked: 'A file may no longer be read',
      memory_revoked: 'A memory may no longer be used',
      not_allowed: 'Not allowed any more',
      not_shared: 'Not shared with this employee',
      paused: 'Emergency pause',
      signed_out: 'Signed out',
      restarted: 'The office was restarted',
      restored: 'A backup was restored',
      changed: 'The task or file changed',
      clock_changed: 'The clock changed',
      approval_required: 'It needs your approval',
      forbidden_tool: 'Never possible for an employee',
      invalid_parameters: 'Details not valid',
      invalid_proposal: 'Request not valid',
      no_task: 'No matching task',
      out_of_scope: 'Outside the permitted area',
      tool_disabled: 'This action is switched off',
      tool_not_granted: 'No permission',
      unknown_agent: 'Unknown employee',
      unknown_tool: 'Unknown action',
      invalid_password: 'Wrong password',
      invalid_setup_code: 'Wrong setup code',
      too_many_attempts: 'Too many attempts',
      forbidden_origin: 'From another page or program',
      not_authenticated: 'Not signed in',
      csrf_failed: 'Without a valid page key',
      not_available: 'Not available',
      not_confirmed: 'Not confirmed',
      damaged: 'Damaged',
      other_key: 'From another office',
      too_new: 'From a newer version',
      no_space: 'Disk full',
      no_access: 'No access to the folder',
      unreachable: 'Folder not available',
      in_use: 'Another program uses the database',
      failed: 'Technical problem',
    },
    facts: {
      task: 'Task',
      mission: 'Part of',
      taskGone: 'not available',
      version: (number: string) => `Version ${number}`,
      count: (number: string) => `${number} more times`,
      entries: (number: string) => `Number: ${number}`,
      changes: (added: string, removed: string) =>
        `Added: ${added} · Removed: ${removed}`,
      test: 'Test',
      automatic: 'By age',
      project: 'Project code',
    },
  },

  /** The state of an employee, as the backend reports it. */
  agentStates: {
    available: 'Available',
    queued: 'Queued',
    thinking: 'Thinking',
    working: 'Working',
    completed: 'Completed',
    paused: 'Paused',
    cancelled: 'Cancelled',
    error: 'Error',
  },

  /** What somebody does in the conference room. */
  meetingRoles: {
    speaking: 'Speaking',
    listening: 'Listening',
    waiting: 'In the meeting',
    minutes: 'Writing the minutes',
  },

  team: {
    note: 'Profiles only. To talk to an employee, select one in the Office View. Who is free now is shown there too.',
    rooms: 'Rooms',
    room: 'Room',
    usedBy: 'Used by',
    size: 'Size',
    workstations: 'Workstations planned',
    system: 'System',
    everyone: 'Everyone',
  },

  settings: {
    language: 'Language',
    appearance: 'Appearance',
    dark: 'Dark',
    light: 'Light',
    account: 'Account',
    accountHelp:
      'You are signed in for up to 12 hours. Signing out closes the office in this browser.',
    signOut: 'Sign out',
    security: {
      title: 'Security',
      change: 'Change password',
      changeHelp:
        'This signs you out in all other browsers and stops answers that are being written. Your data stays as it is.',
      present: 'Current password',
      submit: 'Change password',
      changed: 'The password was changed. All other sessions have ended.',
      forgotten: 'Forgotten password',
      forgottenHelp:
        'It can be removed only on this Mac, in a terminal in the project folder. You then choose a new one with a setup code, and all your data stays. Run:',
    },
    saved:
      'These settings are saved in this browser. The office keeps an encrypted copy, so that backups include them.',
    view: '3D view',
    accessibility: 'Accessibility',
    motion: 'Movement',
    motions: {
      system: 'As set in the system',
      reduced: 'Reduced',
      full: 'Full',
    },
    motionHelp:
      'Reduced movement stops idle movement and gliding camera moves. João still walks when you move him.',
    sound: 'Sound',
    muted: 'Mute all sound',
    volume: 'Volume',
    soundHelp:
      'The office has no sound yet. Your choice is saved for when it does.',
    layout: 'Sidebar and panels',
    wideSidebar: 'Sidebar with names',
    layoutHelp:
      'Panel sizes are saved when you drag an edge. Double-click an edge to reset it.',
    notifications: 'Notifications',
    unreadCount: 'Show the number of unread notifications on the bell',
    brand: 'Company branding',
    brandName: 'Office name',
    company: 'Company name',
    companyHelp: 'Shown on two screens inside the 3D office.',
    slogan: 'Slogan (optional)',
    palette: 'Colours',
    palettes: {
      violet: 'Violet',
      blue: 'Blue',
      teal: 'Teal',
      pink: 'Pink',
      graphite: 'Graphite',
    },
    logo: 'Logo',
    chooseLogo: 'Choose a picture',
    removeLogo: 'Use the original symbol',
    logoHelp: 'PNG, JPEG or WebP, up to 5 MB. It stays on this computer.',
    logoFailed: 'This picture could not be used. Choose another one.',
    saveBrand: 'Save branding',
    restoreBrand: 'Restore original branding',
    brandSaved: 'Branding saved.',
    brandNotSaved:
      'The branding is used now, but the browser could not save it. It lasts until you close the page.',
    brandRestored: 'Original branding restored.',
    brandHelp: 'Employees and their work are not affected.',
    restore: 'Restore default settings',
    restoreHelp:
      'Resets everything on this page except the branding. The language returns to English.',
    confirmRestore: 'Yes, restore',
    cancel: 'Cancel',
    restored: 'Default settings restored.',
  },

  backups: {
    title: 'Backups',
    help: 'A backup holds employees, permissions, memories, tasks, files and settings, encrypted. It stays on this computer and on the disk you choose. Nothing is uploaded.',
    notCurrent: 'No connection. This may be out of date.',
    lastSuccess: 'Last successful backup',
    none: 'No backup yet',
    failing: 'The latest attempt failed.',
    noRecoveryKey:
      'You have no recovery key yet. Without one, backups open only on this Mac. In a terminal, run:',
    create: 'Back up now',
    jobs: {
      backup: 'A backup is being made…',
      test: 'A backup is being restored for a test…',
      verify: 'A backup is being checked…',
      restore: 'A backup is being restored…',
      cleanup: 'Old data is being checked…',
    },
    automatic: 'Make backups automatically while the office runs',
    frequency: 'How often',
    frequencies: {
      'twice-daily': 'Twice a day',
      daily: 'Every day',
      weekly: 'Every week',
    },
    keepDaily: 'Daily backups to keep',
    keepWeekly: 'Weekly backups to keep',
    keepHelp:
      'The newest automatic backup of each day and of each week counts. Older ones are deleted by themselves. Those you make yourself stay until you delete them, unless you turn on automatic deletion of old backups in Privacy.',
    destination: 'Second copy in this folder (optional)',
    destinationHelp:
      'For example on an external disk. In Finder, select the folder and press Option-Command-C to copy its path. Folders that an online service uploads are refused.',
    notConnected:
      'This folder is not available now. The copy follows when the disk is connected.',
    save: 'Save backup settings',
    saved: 'Backup settings saved.',
    list: 'Available backups',
    madeAt: 'Made',
    kind: 'Kind',
    kinds: {
      automatic: 'Automatic',
      manual: 'Made by you',
      'before-restore': 'Before a restore',
    },
    size: 'Size',
    place: 'Place',
    local: 'This Mac',
    external: 'Second folder',
    state: 'State',
    states: {
      ok: 'Usable',
      damaged: 'Damaged',
      other_key: 'From another office',
      too_new: 'From a newer version',
    },
    contents: 'Contents',
    contentsText: (
      employees: string,
      tasks: string,
      memories: string,
      files: string,
      /** Not known for older backups. */
      conversations?: string,
    ) =>
      `Employees: ${employees} · Tasks: ${tasks} · Memories: ${memories} · Files: ${files}${conversations === undefined ? '' : ` · Conversations: ${conversations}`}`,
    opens: 'Opens',
    withRecoveryKey: 'On this Mac, and elsewhere with your recovery key',
    onlyHere: 'Only on this Mac, because it has no recovery key',
    named: (time: string) => `Backup of ${time}`,
    damagedFiles: (count: number, text: string) =>
      count === 1
        ? 'One file was already damaged when this backup was made.'
        : `${text} files were already damaged when this backup was made.`,
    checking: 'Checking everything. This can take a minute…',
    complete: 'This backup is complete and undamaged.',
    tested:
      'The test was successful. This backup can be restored. Nothing in the office was changed.',
    test: 'Test restore',
    testHelp:
      '“Test restore” restores this backup in a folder of its own, checks it and deletes that folder again. The office stays as it is.',
    testedAt: (time: string) => `You tested this backup with success: ${time}.`,
    notTested:
      'This backup was not tested yet. Go back and choose “Test restore” first.',
    back: 'Back',
    verify: 'Check',
    remove: 'Delete backup',
    deleteHelp: 'This backup is deleted for good, in every place shown here.',
    restore: 'Restore…',
    restoreHelp: 'This replaces everything in the office with this backup.',
    restoreKeeps:
      'The present state is first kept as a backup, so you can go back.',
    restorePassword:
      'The office restarts. You sign in with the password from the time of the backup.',
    restoreTasks:
      'Conversations are then as they were in the backup. Tasks that were waiting then start only when you start them.',
    restoreAfter:
      'Automatic deletion is off afterwards, until you turn it on again. The audit log goes on.',
    password: 'Your present password',
    confirmRestore: 'Replace everything',
    restarting:
      'The backup is complete. The office restarts now. Sign in again in a moment.',
    history: 'History',
    events: {
      created: (backup: string) => `Backup made: ${backup}`,
      failed: (backup: string) => `Backup failed. ${backup}`.trim(),
      copied: (backup: string) => `Copied to the second folder: ${backup}`,
      'copy-failed': (backup: string) =>
        `Not copied to the second folder: ${backup}.`,
      verified: (backup: string) => `Checked, undamaged: ${backup}`,
      tested: (backup: string) => `Restored for a test: ${backup}`,
      'verify-failed': (backup: string) => `Check failed: ${backup}.`,
      deleted: (backup: string) => `You deleted: ${backup}`,
      expired: (backup: string) => `Old one deleted: ${backup}`,
      restored: (backup: string) => `Restored: ${backup}`,
      'restore-failed': (backup: string) =>
        `Not restored, nothing changed: ${backup}.`,
    },
    problems: {
      damaged: 'It is damaged.',
      other_key: 'It belongs to another office.',
      too_new: 'It is from a newer version.',
      no_space: 'There is not enough space on the disk.',
      no_access: 'macOS did not allow access to the folder.',
      unreachable: 'The folder is not available.',
      in_use: 'Another program is using the database.',
      failed: 'The reason is not known.',
    },
    failures: {
      signed_out: 'You are signed out. Sign in again.',
      unreachable: 'It did not work. Check the connection and try again.',
      busy: 'Another backup or check is still running. Try again in a moment.',
      damaged: 'This backup is damaged. Nothing was changed.',
      other_key:
        'This backup belongs to another office. It can only be restored in a terminal, with npm run restore-backup.',
      too_new: 'This backup is from a newer version of the office.',
      missing: 'This backup is no longer there. Is the disk connected?',
      storage_full: 'There is not enough space on the disk.',
      invalid_password: 'That is not your password.',
      too_many_attempts: 'Too many attempts. Wait a minute and try again.',
      folder_missing: 'There is no such folder. Is the disk connected?',
      folder_protected: 'The office may not write in this folder.',
      folder_refused:
        'Choose another folder. This one belongs to the office or to a code repository.',
      folder_synced:
        'An online service uploads this folder. Choose one that stays on your own disks.',
    },
  },

  build: {
    notSaved:
      'Saving comes in a later step. Your changes stay until you reload the page or sign out. Office View and the employees keep using the saved office.',
    undo: 'Undo',
    redo: 'Redo',
    discard: 'Discard changes',
    discardTitle: 'Discard all changes?',
    discardText:
      'The furniture goes back to the saved office. This can’t be undone.',
    discardConfirm: 'Yes, discard',
    fine: 'Fine grid: 5 cm instead of 25 cm (G)',
    room: 'Room',
    item: 'Furniture',
    none: 'Nothing selected',
    fixedName: (name: string) => `${name} (fixed)`,
    position: (x: string, z: string) =>
      `Middle: ${x} m from the west wall, ${z} m from the north wall`,
    move: 'Move',
    rotate: 'Rotate (R)',
    place: 'Place',
    start: 'Click a piece of furniture, or choose it from the list.',
    ready: 'Press Enter or use Move, and then choose a new place.',
    fits: 'It fits here. Click or press Enter to place it.',
    checking: 'Free so far. Checking whether everything can be reached…',
    fixed: {
      installed: 'It is fixed: it belongs to this place in the building.',
      support: 'It is fixed, because something else stands on it.',
      workstation:
        'It is fixed, because it belongs to an employee’s or your workstation.',
      meeting: 'It is fixed, because meetings use this table and its chairs.',
    },
    rules: {
      'too-many-items': 'The office has no room for more furniture.',
      'repeated-id': 'This piece of furniture already exists.',
      'unknown-room': 'This room doesn’t exist.',
      'outside-room': 'Furniture must stand completely inside one room.',
      'touches-wall': 'A wall is in the way.',
      'blocks-entrance': 'It would block an entrance.',
      'blocks-route': 'It would block a marked route.',
      overlaps: (name: string) => `Something is in the way: ${name}.`,
      'rugs-overlap': (name: string) =>
        `It overlaps another rug: ${name}. That is allowed.`,
      'seat-unreachable': (name: string) =>
        `Nobody could reach this seat any more: ${name}.`,
      ownSeat: 'Nobody could reach this seat here.',
      workstation: (room: string) =>
        `It would close off a workstation: ${room}.`,
      meetingPoint: (room: string) =>
        `It would close off a place to stand: ${room}.`,
    },
    helpKeys: 'Furniture, by keyboard:',
    helpKeysText:
      'choose it from the list in the panel, then click the 3D view or reach it with Tab. The arrow keys move it, R turns it, Enter places it and Escape puts it back. G changes the grid. Ctrl or Cmd + Z undoes, and with Shift it does it again.',
    helpMouseText:
      'click a piece of furniture, choose Move, and click its new place. Drag to move the camera, right-drag to rotate it, and scroll to zoom.',
  },
  view: {
    label: '3D office preview',
    canvas: '3D view',
    loading: 'Loading 3D view…',
    unreachable: "João can't walk there. Click a free place on the floor.",
    charactersFailed:
      'The characters could not be loaded. Reload the page to try again.',
    following: (name: string) => `The camera follows ${name}.`,
    deskIn: (name: string, room: string) => `${name}’s desk: ${room}`,
    stopFollowing: 'Stop (Esc)',
    exitFocusMode: 'Exit Focus Mode (Esc)',
    unavailable: '3D view unavailable',
    /** The link stands between the two parts of the sentence. */
    unavailableHelp:
      'Your browser could not start or keep running WebGL 2. The rest of the page still works, and the',
    teamLink: 'Team page',
    teamLinkHelp: 'lists everyone and every room.',
    tryAgain: 'Try again',
  },

  toolbar: {
    label: 'View controls',
    rotateLeft: 'Rotate left',
    rotateRight: 'Rotate right',
    pan: 'Pan',
    panUp: 'Pan up',
    panLeft: 'Pan left',
    panRight: 'Pan right',
    panDown: 'Pan down',
    zoomOut: 'Zoom out',
    zoomIn: 'Zoom in',
    reset: 'Reset view',
    names: 'Employee names',
    guides: 'Navigation guides',
    options: 'View options',
    quality: 'Graphics quality',
    idleMovement: 'Idle movement',
    demo: 'Animation demo',
    demoHelp: (employees: string) =>
      `The demo shows a movement on all ${employees} employees. It is only a preview: nobody is working or talking.`,
    help: 'Controls and help',
    fullscreen: 'Fullscreen',
    noFullscreen: 'Fullscreen (not available in this browser)',
    focusMode: 'Focus Mode',
  },

  quality: { low: 'Low', medium: 'Medium', high: 'High' },

  /** Movements only. They show no real activity. */
  animations: {
    idle: 'Off (standing)',
    walking: 'Walking on the spot',
    sitting: 'Sitting',
    typing: 'Typing',
    talking: 'Conversation',
    speaking: 'Speaking in a meeting',
  },

  help: {
    move: 'Move João:',
    moveText:
      'click a free place on the floor. By keyboard, click the 3D view or reach it with Tab, then hold W, A, S, D or the arrow keys. Up is always away from you, whichever way the view is turned. João walks around walls, furniture and people.',
    camera: 'Camera, by keyboard:',
    cameraText:
      'Shift + arrows to move, Q and E to rotate, plus and minus to zoom, and Home to reset. Any of them stops following an employee, and so does Escape.',
    mouse: 'Mouse:',
    mouseText:
      'drag to move the camera, right-drag to rotate, scroll to zoom, and click a person to select them.',
  },

  activity: {
    filter: 'Filter activity',
    list: 'Activity list',
    noAgents: 'No agent activity yet. Conversations are in the employee panel.',
    filters: {
      all: 'All',
      tasks: 'Tasks',
      conversations: 'Conversations',
      meetings: 'Meetings',
      approvals: 'Approvals',
      system: 'System',
      errors: 'Errors',
    },
    /** What is said when a filter finds nothing. */
    empty: {
      all: 'Nothing has happened yet',
      tasks: 'No task activity yet',
      conversations: 'No conversations yet',
      meetings: 'No meetings yet',
      approvals: 'No approval requests yet',
      system: 'No system events yet',
      errors: 'No errors',
    },
    kinds: {
      task: 'Task',
      conversation: 'Conversation',
      meeting: 'Meeting',
      approval: 'Approval',
      file: 'File',
      memory: 'Memory',
      system: 'System',
    },
    levels: {
      info: 'Information',
      success: 'Success',
      warning: 'Warning',
      error: 'Error',
    },
    times: (count: string) => `${count} times`,
  },

  events: {
    'backend-connected': 'Backend connected',
    'backend-unavailable': 'Backend unavailable',
    'backend-lost': 'Backend connection lost',
    'backend-restored': 'Backend connection restored',
    'view-unavailable': '3D view unavailable',
    'characters-unavailable': 'The characters could not be loaded',
    'office-paused': 'You paused the office. All AI work was stopped',
    'office-resumed': 'You resumed the office',
    'backup-created': 'A backup was made',
    'backup-failed': 'A backup failed. See Backups in Settings.',
    'backup-restored': 'A backup was restored',
    'restore-failed': 'A backup could not be restored. Nothing was changed.',
    'demo-approval': 'An employee asks for your approval.',
    'demo-completed': 'A task is completed.',
    'demo-failed': 'A task has failed.',
  },

  /** What an employee did, for the activity feed. */
  agentEvents: {
    'request-queued': (name: string) => `${name} is waiting for the AI`,
    'request-started': (name: string) => `${name} started an answer`,
    'request-answered': (name: string) => `${name} answered`,
    'request-cancelled': (name: string) =>
      `The request to ${name} was cancelled`,
    'request-failed': (name: string) => `${name} could not answer.`,
    'approval-requested': (name: string) => `${name} asks for your approval`,
    'approval-approved': (name: string) =>
      `You approved a request from ${name}`,
    'approval-denied': (name: string) => `You denied a request from ${name}`,
    'approval-expired': (name: string) => `A request from ${name} has expired`,
    'approval-cancelled': (name: string) =>
      `A request from ${name} was withdrawn`,
  },

  /** What happened to a task. */
  taskEvents: {
    'task-created': (name: string, task: string) =>
      `You saved ${task} for ${name}`,
    'task-queued': (name: string, task: string) => `You gave ${name} ${task}`,
    'task-started': (name: string, task: string) => `${name} started ${task}`,
    'task-completed': (name: string, task: string) =>
      `${name} completed ${task}`,
    'task-failed': (name: string, task: string) =>
      `${name} could not complete ${task}.`,
    'task-cancelled': (name: string, task: string) =>
      `You cancelled ${task} (${name})`,
    'task-held': (name: string, task: string) =>
      `The pause stopped ${task} (${name})`,
    'task-interrupted': (name: string, task: string) =>
      `The backend was restarted. ${task} (${name}) waits for you`,
    'task-planned': (name: string, task: string) =>
      `${name} suggests a plan for ${task}`,
    'task-unclear': (name: string, task: string) =>
      `${name} has questions about ${task}`,
    'task-plan-accepted': (name: string, task: string) =>
      `You accepted the plan for ${task} (${name})`,
    'task-plan-rejected': (name: string, task: string) =>
      `You rejected the plan for ${task} (${name})`,
    'task-delegated': (name: string, task: string) =>
      `${name} got a part of a plan: ${task}`,
    'task-parts-ended': (name: string, task: string) =>
      `All parts of ${task} have ended (${name})`,
    'task-report-queued': (name: string, task: string) =>
      `${name} combines the results of ${task}`,
    'task-report-approved': (name: string, task: string) =>
      `You let ${name} combine what there is for ${task}`,
    'task-completed-partly': (name: string, task: string) =>
      `${name} completed ${task}, but parts are missing`,
    'task-ready': (name: string, task: string) =>
      `${name} can go on with ${task}`,
    'task-blocked': (name: string, task: string) =>
      `${name} can’t go on with ${task}. It waits for you`,
  },

  /** What happened in a meeting. */
  meetingEvents: {
    'meeting-created': (_name: string, meeting: string) =>
      `You prepared ${meeting}`,
    'meeting-proposed': (name: string, meeting: string) =>
      `${name} proposes ${meeting}`,
    'meeting-started': (name: string, meeting: string) =>
      `You started ${meeting}, led by ${name}`,
    'meeting-spoke': (name: string, meeting: string) =>
      `${name} spoke in ${meeting}`,
    'meeting-remarked': (_name: string, meeting: string) =>
      `You said something in ${meeting}`,
    'meeting-answered': (name: string, meeting: string) =>
      `${name} answered you in ${meeting}`,
    'meeting-answer-skipped': (_name: string, meeting: string) =>
      `You let ${meeting} go on without an answer`,
    'meeting-your-turn': (_name: string, meeting: string) =>
      `Everyone has spoken in ${meeting}. It is your turn`,
    'meeting-stopped': (_name: string, meeting: string) =>
      `You paused ${meeting}`,
    'meeting-held': (_name: string, meeting: string) =>
      `The pause stopped ${meeting}`,
    'meeting-interrupted': (_name: string, meeting: string) =>
      `The backend was restarted. ${meeting} waits for you`,
    'meeting-blocked': (_name: string, meeting: string) =>
      `${meeting} can’t go on and waits for you.`,
    'meeting-completed': (name: string, meeting: string) =>
      `${name} wrote the minutes of ${meeting}`,
    'meeting-cancelled': (_name: string, meeting: string) =>
      `You cancelled ${meeting}`,
    'meeting-tasks-added': (_name: string, meeting: string) =>
      `You made tasks of action items from ${meeting}`,
  },

  /** What the CEO did with a file. */
  fileEvents: {
    'file-added': (file: string) => `You added ${file}`,
    'file-changed': (file: string) => `You changed the details of ${file}`,
    'file-deleted': (file: string) => `You deleted ${file}`,
  },

  notifications: {
    title: 'Notifications',
    unread: (count: string) => `Notifications, ${count} unread`,
    markAllRead: 'Mark all as read',
    markRead: 'Mark as read',
    read: 'Read',
    clear: 'Clear',
    empty: 'No notifications. Approval requests and problems will appear here.',
    showExamples: 'Show examples',
    examplesHelp: 'Adds three labelled demo notices.',
  },

  tasks: {
    showOlder: 'Show older finished tasks',
    demoTitle: 'Demo data.',
    demoText:
      'These tasks are invented. Nobody is working on them, and they are not counted anywhere else.',
    noneTitle: 'No tasks yet.',
    noneText: 'Give an employee the first one with “New task”.',
    unknownTitle: 'No connection to the backend.',
    unknownText: 'What is shown here may be out of date.',
    showDemo: 'Show demo tasks',
    employee: 'Employee',
    everyone: 'Everyone',
    create: 'New task',
    edit: 'Edit task',
    title: 'Title',
    description: 'What should be done?',
    choose: 'Choose…',
    priority: 'Priority',
    deadline: 'Deadline',
    deadlineOptional: 'Deadline (optional)',
    overdue: 'Overdue',
    onlyText:
      'The employee writes a text as the result. Nothing is sent, booked or changed outside the office.',
    pausedHelp:
      'The office is paused. Tasks can be saved, and started after you resume.',
    saveDraft: 'Save as draft',
    save: 'Save',
    start: 'Start',
    startAgain: 'Start again',
    cancelTask: 'Cancel task',
    close: 'Close',
    createdAt: 'Created',
    result: 'Result',
    partialResult: 'Incomplete result',
    writtenBy: (model: string) => `Written by ${model}.`,
    history: 'Attempts',
    attempt: (number: string) => `Attempt ${number}`,
    none: 'None',
    more: (count: string) => `and ${count} more`,
    worksOn: (title: string) => `Works on “${title}”`,
    named: (title: string) => `“${title}”`,
    unnamed: 'a task',
    inProgressHelp: 'Tasks that an employee works on now',
    completedHelp: 'Tasks that have a complete result',
    /** Dividing a task among the team. */
    plan: {
      choose: 'Plan with the team',
      chooseHelp:
        'The employee first suggests how to divide this among the team. Nothing starts before you accept the plan. Private memories are not used, because others read the texts.',
      noFiles:
        'A task with files can’t be planned with the team. Attach them to one of its parts instead.',
      title: 'Suggested plan',
      help: 'Remove the tick from parts that you don’t want. Accepted parts become tasks and start at once.',
      helpLinked:
        'A part that needs another one is chosen together with it, and waits for its result.',
      needs: (titles: string) => `Needs first: ${titles}`,
      needed: 'Needs first',
      contributions: 'Used from colleagues',
      contributionsHelp:
        'Exactly this was given to the employee for the latest attempt.',
      from: (name: string) => `From ${name}`,
      shortened: 'Not complete. Marks in the text show where and why.',
      incomplete: 'not complete',
      questions: 'Open questions',
      answer:
        'To answer, edit the description of the task and let it be planned again.',
      accept: 'Accept plan',
      reject: 'Reject plan',
      again: 'Plan again',
      parts: 'Parts',
      partOf: (title: string) => `Part of “${title}”`,
      waits: 'A plan waits for your decision.',
      unclear: 'There are questions before this can be planned.',
      ended:
        'Not every part is completed. Start a part again, or have what there is combined.',
    },
    /** Combining the results of a divided task. */
    report: {
      title: 'Final report',
      titlePartial: 'Final report, not complete',
      ready: (name: string) =>
        `All parts are completed. ${name} can combine them into one text.`,
      gaps: 'Not everything is there. You can start a part again, or have the finished parts combined without these:',
      gapsHelp:
        'The report then says what is missing. Afterwards no part can be started again.',
      cancels: 'These parts are not finished and would be cancelled:',
      confirmCancel: 'Cancel these parts when the report is finished',
      write: 'Write final report',
      writeAnyway: 'Combine what there is',
      partial: 'not complete itself',
      basis: 'What the report is based on',
      basisAll: 'All parts went into it. The office has recorded this.',
      basisPartial:
        'You agreed to a report with gaps. The office has recorded how each part stood then.',
      used: 'Used',
      check:
        'The AI can combine correct texts wrongly. Compare important figures and dates with the parts.',
      usedPartial: 'Used, but not complete itself',
      missing: 'Missing',
      isPartial: 'The final report is not complete: parts are missing.',
      isWritten: 'The results of the parts are combined into the final report.',
      /** Also why a finished text is not in it. */
      problems: {
        cut_off:
          'The final report reached the length limit. You can have it written again.',
        too_long:
          'The task and the results together are too long for the model.',
        dependency:
          'Not every part is completed. Start a part again, or have what there is combined.',
        not_allowed:
          'The permissions no longer allow this employee to work with a colleague whose text is needed.',
        memory_revoked:
          'A finished text is based on a memory that was deleted or taken away from the employee who writes the report.',
        not_shared: 'A finished text looks like a secret, so it is not used.',
        unreadable: 'A finished text is damaged and can’t be read.',
        file_revoked:
          'A finished text is based on a file that was deleted, or that the employee who writes the report may not read.',
      },
    },
    /** Why it has stopped or waits. */
    problems: {
      paused: 'Stopped by the emergency pause. Start it when you are ready.',
      interrupted:
        'The backend stopped during this task. Check it before you start it again.',
      cut_off:
        'The result reached the length limit. Ask for less, or split the task.',
      too_long: 'This is too long for the model. Shorten the description.',
      invalid_plan:
        'The suggested plan could not be used, so nothing was created. Plan it again, or describe the task more clearly.',
      dependency:
        'A part that this one needs has stopped. Start that part again, or cancel this one.',
      not_allowed:
        'The permissions no longer allow this work for this employee. Choose somebody else, or cancel it.',
      memory_revoked:
        'A memory behind this part, or behind a result it needs, was deleted or taken away from this employee. Choose somebody who may use it, or cancel this part.',
      not_shared:
        'A result that this part needs looks like a secret, so it was not given to this employee.',
      unreadable: 'A result that this part needs is damaged and can’t be read.',
      file_revoked:
        'A file behind this task, or behind a result it needs, was deleted or is not for this employee. Edit the task, or change the permission or the area of the file.',
      file_unusable:
        'An attached file is damaged, or nothing in it can be used. Edit the task and choose another one.',
      approval_denied:
        'You did not allow an attached file to be read. Start the task again to be asked again, or edit it and remove the file.',
      approval_ended:
        'The request for your approval has expired, or you signed out. Start the task again to be asked again.',
    },
    /** Why the backend didn't do it. */
    failures: {
      model_unavailable:
        'This model is not installed, or its provider does not answer. The task was not saved.',
      signed_out: 'Your session has ended. Sign in again.',
      unreachable: 'The backend did not confirm this. Try again.',
      outdated:
        'The task has changed meanwhile. Close this and check it again.',
      paused: 'The office is paused.',
      too_many: 'There are too many open tasks. Finish or cancel some first.',
      not_allowed:
        'The permissions or the limits don’t allow this for this employee.',
      blocked: 'A part that this one needs has stopped. Start that one first.',
      incomplete: 'Something is missing for the report. Close this and check.',
      closed:
        'The final report is being written or finished, so this part stays as it is.',
      file_refused:
        'This employee may not read an attached file, or it was deleted. Remove it or choose somebody else.',
      file_unusable:
        'An attached file is damaged, or nothing in it can be used. Remove it.',
    },
    asksApproval:
      'This task needs your approval to read a protected file. You find the request in the notifications.',
    attemptKinds: { text: 'text', plan: 'plan', report: 'final report' },
    attemptStates: {
      running: 'running',
      completed: 'completed',
      failed: 'failed',
      cancelled: 'cancelled',
      interrupted: 'interrupted',
    },
    count: 'tasks',
    demoCount: 'demo tasks',
    columns: {
      planned: { title: 'To do', empty: 'Nothing to do' },
      running: { title: 'In progress', empty: 'Nothing in progress' },
      waiting: { title: 'Waiting', empty: 'Nothing is waiting' },
      completed: { title: 'Completed', empty: 'Nothing completed' },
      stopped: {
        title: 'Failed or cancelled',
        empty: 'Nothing failed or cancelled',
      },
    },
    states: {
      draft: 'Draft',
      queued: 'Queued',
      running: 'Running',
      waiting_dependency: 'Waiting for another task',
      waiting_input: 'Waiting for you',
      awaiting_approval: 'Awaiting your approval',
      completed: 'Completed',
      failed: 'Failed',
      cancelled: 'Cancelled',
    },
    priorities: {
      high: 'High priority',
      medium: 'Medium priority',
      low: 'Low priority',
    },
  },

  /** Discussions of several employees, which only the CEO starts. */
  /** Deleting tasks, meetings and earlier profiles for good. */
  deletion: {
    open: 'Delete…',
    title: (name: string) => `Delete “${name}” for good?`,
    allVersions: 'Delete all earlier versions…',
    onlyMission:
      'This task is part of a mission. It can only be deleted with the whole mission.',
    forGood:
      'Everything listed here is deleted together from the office. This can’t be undone.',
    tasks: 'Tasks',
    meetings: 'Meetings',
    files: 'Saved results',
    unreadable: 'This name can’t be read',
    versions: (numbers: string) =>
      `Earlier versions of the profile: ${numbers}. The current version stays.`,
    approvals: (count: string) =>
      `Requests for approval that are over and go too: ${count}.`,
    memories: (count: string) =>
      `Memories from these tasks that stay: ${count}. Who can use them doesn’t change. Only the link to the task goes.`,
    backups:
      'Earlier backups and upgrade copies can still hold this data, encrypted. Restoring one brings it back.',
    outside:
      'Files you saved outside the office and exports are not deleted. The audit log records what kind of data was deleted and how much, without names or texts.',
    deleteFiles: 'Also delete the saved results',
    filesStay:
      'They stay in Files as “Only me”. Employees can no longer use them, also if you had shared them.',
    filesGo: 'They are deleted for good, also where other work uses them.',
    running:
      'Something here is still going on or waiting in the queue. Cancel it first, and then check again.',
    again: 'Check again',
    confirm: 'Delete for good',
    failures: {
      signed_out: 'Your session has ended. Sign in again.',
      unreachable:
        'The backend did not answer. Check again to see whether it was deleted.',
      not_saved: 'This did not work, so nothing was deleted. Try again.',
      invalid_password: 'That is not your password. Nothing was deleted.',
      too_many_attempts: 'Too many attempts. Wait a minute and try again.',
      outdated:
        'Something has changed, so nothing was deleted. Look at the new list first.',
      running: 'Something is going on again, so nothing was deleted.',
      busy: 'A backup or check is still running, so nothing was deleted. Try again in a moment.',
      paused:
        'The office is paused, so nothing was deleted or turned on. Resume it first.',
      gone: 'This no longer exists, or can’t be deleted alone.',
    },
  },
  meetings: {
    showOlder: 'Show older ended meetings',
    noneTitle: 'No meetings yet.',
    noneText:
      'Prepare the first one with “New meeting”, or ask an employee in a task whether one would help.',
    create: 'New meeting',
    edit: 'Edit meeting',
    prepare: 'Save',
    topic: 'Topic',
    purposeOptional: 'What should come of it? (optional)',
    agenda: 'Agenda',
    agendaHelp: (points: string, characters: string) =>
      `One point on each line, at most ${points}, each up to ${characters} characters.`,
    participants: 'Participants',
    participantsHelp: (fewest: string, most: string) =>
      `Choose ${fewest} to ${most} employees.`,
    length: (turns: string) =>
      `${turns} contributions in equal rounds, then the minutes`,
    progress: (spoken: string, turns: string) =>
      `${spoken} of ${turns} contributions`,
    leader: 'Leads and writes the minutes',
    leads: 'leads',
    taskOptional: 'About a task (optional)',
    taskHelp:
      'The participants get the title and description of this task, but not its result or files.',
    onlyText:
      'The employees only discuss in writing. Nothing is sent, booked or decided without you.',
    about: 'About the task:',
    aboutThis: 'Meeting about this:',
    fromMeeting: 'Made in the meeting:',
    start: 'Start meeting',
    goOn: 'Go on',
    stop: 'Pause meeting',
    finish: 'End with minutes',
    finishHelp:
      'Nobody else speaks. The minutes are written about what was said until now.',
    minutesAgain: 'Write the minutes',
    cancel: 'Cancel meeting',
    decline: 'Decline',
    kept: 'What was said is kept. You decide whether it goes on.',
    pausedHelp:
      'The office is paused. Meetings can be prepared, and started after you resume.',
    speaks: (name: string) => `${name} is speaking…`,
    writesMinutes: (name: string) => `${name} is writing the minutes…`,
    waitsForAi: 'Waiting for the AI…',
    thinks: (name: string) => `${name} is thinking…`,
    answersYou: (name: string) => `${name} is answering you…`,
    open: 'Open meeting',
    sit: 'Take a seat',
    standUp: 'Stand up',
    attend: 'I take part',
    attendHelp:
      'You can say something and ask questions. After the last contribution the meeting waits for you.',
    observeHelp: 'You only observe. The minutes are written by themselves.',
    say: 'Say something',
    remark: 'Your remark or question',
    remarkTo: 'To',
    everyone: 'Everyone',
    toEveryone: 'everyone',
    youTo: (name: string) => `You to ${name}`,
    wantAnswer: 'Ask for an answer',
    sendRemark: 'Say it',
    remarksLeft: (remarks: string, answers: string) =>
      `Left in this meeting: remarks ${remarks}, answers ${answers}. A question to everyone is answered by the leader.`,
    noRemarksLeft: 'You have used all your remarks in this meeting.',
    answersTo: (number: string) => `Answers ${number}`,
    answerOpen: (name: string) => `${name} has not answered yet.`,
    answerSkipped: (name: string) => `Without an answer from ${name}.`,
    askAnother: 'Ask somebody else as well',
    skipAnswer: 'Go on without the answer',
    condensed:
      'Older contributions were shortened for the model here. Your remarks were not.',
    inOne: 'Takes part in a meeting',
    discussion: 'Discussion',
    minutes: 'Minutes',
    decisions: 'Suggested decisions',
    questions: 'Open questions',
    actions: 'Action items',
    actionsHelp:
      'These are suggestions. Choose the ones you want. Each becomes a draft of a task, and starts only when you start it.',
    noActions: 'There are none.',
    from: (numbers: string) => `(based on ${numbers})`,
    addTasks: 'Make tasks of the chosen ones',
    openTask: 'Open the task',
    proposal: 'Proposal',
    proposedBy: (name: string) => `${name} proposes this meeting.`,
    ask: 'Would a meeting help?',
    askHelp:
      'The employee answers, and may prepare a meeting. Nothing starts without you.',
    thinking: (name: string) => `${name} is thinking about it…`,
    proposed: 'There is a proposal for you.',
    notNeeded: 'No meeting is needed.',
    invalidProposal: 'The proposal could not be used, so nothing was created.',
    named: (title: string) => `“${title}”`,
    unnamed: 'a meeting',
    states: {
      draft: 'Not started',
      running: 'Running',
      waiting: 'Waiting for you',
      completed: 'Completed',
      cancelled: 'Cancelled',
    },
    /** Why it waits. */
    problems: {
      cut_off: 'The minutes reached the length limit.',
      interrupted: 'The backend stopped during this meeting.',
      invalid_minutes:
        'The minutes did not fit what was said, so they were not used.',
      not_allowed: 'Somebody can no longer take part.',
      memory_revoked:
        'A memory that was used was deleted or taken away from a participant.',
      not_shared: 'A text looks like a secret, so nobody else was given it.',
      unreadable: 'Something that was said is damaged and can’t be read.',
      your_turn:
        'Everyone has spoken. Ask something else, or have the minutes written.',
      too_long: 'The meeting has become too long for the model.',
    },
    /** Why the backend didn't do it. */
    failures: {
      signed_out: 'Your session has ended. Sign in again.',
      unreachable: 'The backend did not confirm this. Try again.',
      outdated:
        'The meeting has changed meanwhile. Close this and check it again.',
      paused: 'The office is paused.',
      too_many: 'There are too many open meetings. End or cancel some first.',
      too_many_tasks:
        'There are too many open tasks. Finish or cancel some first.',
      running: 'Another meeting is still running. End or pause it first.',
      not_allowed: 'The permissions or the limits don’t allow this.',
      secret:
        'This looks like it holds a password, a key or a card number. Remove it first.',
    },
  },

  files: {
    title: 'Files',
    noneTitle: 'No files yet.',
    noneText:
      'Add the first ones with “Add files”. They are kept encrypted on this computer.',
    search: 'Search',
    add: 'Add files',
    addNow: 'Add',
    adding: 'Adding…',
    edit: 'Edit details',
    save: 'Save to computer',
    remove: 'Delete file',
    removeHelp: 'The file is deleted for good. This cannot be undone.',
    choose: 'Choose files',
    kinds: (size: string) =>
      `Text, CSV, JSON, PDF, Word, Excel, PowerPoint and pictures, up to ${size} each.`,
    name: 'Name',
    area: 'Area',
    allAreas: 'All areas',
    belongsTo: 'Belongs to',
    you: 'You',
    nobody: 'Nobody in particular',
    folder: 'Folder',
    folderOptional: 'Folder (optional)',
    tasks: 'Tasks',
    tasksOptional: 'Tasks (optional)',
    size: 'Size',
    addedAt: 'Added',
    origin: 'Origin',
    addedByYou: 'Added by you',
    byAi: 'Made by an AI.',
    byAiShort: 'AI',
    readers: 'May be read by',
    onlyYou: 'only you',
    youToo: 'you',
    withApproval: (name: string) => `${name} (only with your approval)`,
    readHelp:
      'They read a text file only when you attach it to a task or a message.',
    belongsOnly: 'Only attached files are read. Attach them with “Edit”.',
    /** Files that an employee reads for one task or message. */
    attach: {
      title: 'Files to read',
      count: (count: string) => `Files to read (${count})`,
      choose: 'Choose a file…',
      add: 'Attach',
      remove: (path: string) => `Don’t attach ${path}`,
      chooseEmployee: 'Choose the employee first.',
      none: (name: string) =>
        `There is no text, Markdown, CSV or JSON file that ${name} may read.`,
      help: (most: string, longest: string) =>
        `Up to ${most} files and ${longest} characters in total, less for tables with many numbers. What is cut is marked. Lines that look like a secret are left out.`,
      refused: (name: string) => `${name} may not read this now.`,
      asks: '(asks for your approval each time)',
      deleted: 'deleted file',
      shortened: 'not complete',
      indirect: 'through a colleague',
      read: (names: string) => `Files read: ${names}.`,
      unread: (names: string) => `Attached, not read: ${names}.`,
      reads: (name: string) => `${name} reads for this task:`,
    },
    hiddenFrom: (name: string) =>
      `${name} may not read all of these files, because of their area.`,
    keepResult: 'Save result as a file',
    preview: 'Content of the file',
    loading: 'Loading…',
    noPreview: 'This file can’t be shown here. Save it to open it.',
    onlyStart: 'Only the beginning is shown. Save the file to see all of it.',
    shown: (shown: string, all: string) => `${shown} of ${all} files`,
    unnamed: 'a file',
    someFailed: 'Some files were not added.',
    areas: {
      'ceo-private': 'Only me',
      'own-workspace': 'Workspace of one employee',
      'approved-summaries': 'Approved summaries',
      'finance-documents': 'Finance documents',
      'academic-documents': 'Academic documents',
      'language-records': 'Language learning',
      'research-documents': 'Research documents',
      'project-code': 'Project files',
      'security-logs': 'Security logs',
    },
    /** Why it was not done. */
    failures: {
      signed_out: 'Your session has ended. Sign in again.',
      unreachable: 'The backend did not confirm this. Try again.',
      outdated: 'The file has changed meanwhile. Close this and check it.',
      damaged:
        'The stored file is missing or was changed outside the office, so it is not opened.',
      name_taken: 'Another file in this place has the same name.',
      no_access: 'This employee may not read files in this area.',
      storage_full: 'There is no room for more files. Delete some first.',
      too_large: 'This file is too large.',
      unsupported:
        'This kind of file can’t be kept, or its content doesn’t match its name.',
      bad_name:
        'This name can’t be used. Avoid : % \\ and a dot at the start or end.',
    },
  },

  /** What the employees remember. A part of the Files page. */
  memories: {
    title: 'Memories',
    parts: 'Files and memories',
    shared: 'shared knowledge',
    noneTitle: 'No memories yet.',
    noneText:
      'Write the first one with “New memory”, or ask an employee for suggestions in a conversation or a task.',
    create: 'New memory',
    edit: 'Edit memory',
    review: 'Review suggestion',
    decide: 'Review…',
    reviewHelp:
      'An AI has written this. Correct it if needed. It is saved and used only after you confirm it.',
    text: 'What to remember',
    textHelp: (longest: string) =>
      `Up to ${longest} characters. Short ones work best. Never write passwords, keys or card numbers here.`,
    kind: 'Kind',
    allKinds: 'All kinds',
    kinds: {
      preference: 'Preference',
      project: 'Project',
      instruction: 'Instruction',
      fact: 'Fact',
    },
    audience: 'For',
    audiences: {
      private: 'One employee',
      selected: 'Chosen people',
      everyone: 'All employees',
    },
    audienceHelp: {
      private: 'Private memory: only this employee can use it.',
      selected:
        'Shared knowledge: everyone in a chosen department can use it, and every chosen employee.',
      everyone: 'Shared knowledge: every employee can use it.',
    },
    departments: 'Departments',
    usableBy: 'Can be used by',
    changedAt: 'Changed',
    remove: 'Delete memory',
    removeHelp:
      'The memory is deleted for good. Answers that were already written stay as they are.',
    confirm: 'Confirm and save',
    refuse: 'Discard',
    waiting: 'Waiting for your confirmation',
    waitingHelp:
      'Nobody uses these yet. They are kept only until you sign out or the backend stops.',
    suggest: 'Suggest memories',
    suggestHelp:
      'The AI looks for something worth remembering in what you wrote. You decide what is saved.',
    looking: (name: string) => `${name} is looking for something to remember…`,
    lookingNow: 'Looking for something to remember…',
    found: (count: string, one: boolean) =>
      `${count} ${one ? 'suggestion waits' : 'suggestions wait'} for you.`,
    nothingFound: 'Nothing new to remember was found.',
    withheld: 'Something was left out because it looked like a secret.',
    reviewNow: 'Review now',
    used: (count: string, one: boolean) =>
      `Received ${count} ${one ? 'memory' : 'memories'}`,
    suggestedBy: (
      name: string,
      model: string,
      source: 'task' | 'deleted' | 'conversation',
    ) =>
      `Suggested by ${name} with ${model}, from ${{ task: 'a task', deleted: 'a task that was deleted', conversation: 'a conversation' }[source]}.`,
    edited: 'You changed the words.',
    automatic: 'Saved automatically.',
    shown: (shown: string, all: string) => `${shown} of ${all} memories`,
    mode: 'Saving of suggestions',
    modes: { manual: 'Manual', automatic: 'Automatic' },
    modeHelp: {
      manual: 'You confirm every suggestion before it is saved.',
      automatic:
        'For later AI services. You will switch it on yourself, and can still correct and delete everything.',
    },
    /** Why it was not done. */
    failures: {
      signed_out: 'Your session has ended. Sign in again.',
      unreachable: 'The backend did not confirm this. Try again.',
      outdated: 'This has changed meanwhile. Close this and check it.',
      secret:
        'This looks like a password, a key or a card number, so it is not saved. Remove it or say it differently.',
      storage_full: 'There are too many memories. Delete some first.',
      not_available: 'This mode can’t be used yet.',
    },
  },

  /** What happened to a memory. The name is an employee or shared knowledge. */
  memoryEvents: {
    'memory-suggested': (name: string) => `${name} has suggested a memory`,
    'memory-saved': (name: string) => `A memory was saved (${name})`,
    'memory-changed': (name: string) => `You changed a memory (${name})`,
    'memory-deleted': (name: string) => `You deleted a memory (${name})`,
    'memory-refused': (name: string) => `You discarded a suggestion (${name})`,
  },

  /** Counted by the backend, from what is stored. */
  figures: {
    now: 'Now',
    results: 'Results',
    byEmployee: 'By employee',
    period: 'Period',
    periods: {
      today: 'Today',
      week: 'Last 7 days',
      month: 'Last 30 days',
      all: 'All time',
    },
    completed: 'Completed tasks',
    failed: 'Failed tasks',
    cancelled: 'Cancelled tasks',
    workingTime: 'AI working time',
    taskRequests: 'AI requests for tasks',
    chatRequests: 'AI requests in conversations',
    characters: 'Characters written',
    meaning:
      'A task counts on the day it ended, and a request on the day it began. Working time is the time the AI needed. Movement in the 3D office never counts.',
    memoryRequests: (count: string) =>
      `AI requests for memory suggestions: ${count}.`,
    meetingRequests: (count: string) => `AI requests in meetings: ${count}.`,
    unanswered: (count: string) =>
      `AI requests without a complete answer: ${count}.`,
    unknown: (count: string) =>
      `AI requests whose time or text is unknown, and missing from the sums: ${count}.`,
    simulated: (count: string) =>
      `Invented test answers included here: ${count}.`,
    notKnown: 'The backend did not answer, so nothing is known now.',
    performanceOf: (name: string) => `Performance of ${name}`,
    usageHelp: (requests: string, characters: string) =>
      `Requests to the AI today: ${requests}. Characters written: ${characters}`,
  },

  /** Invented examples, by the ID of the demo task. */
  demoTasks: {
    'demo-1': {
      title: 'Plan the week',
      description: 'Collect open topics and suggest an order.',
    },
    'demo-2': {
      title: 'Sort sample expenses',
      description: 'Group the rows of an invented CSV file.',
    },
    'demo-3': {
      title: 'Practise Czech greetings',
      description: 'Prepare a short vocabulary list.',
    },
    'demo-4': {
      title: 'Compare note-taking methods',
      description: 'Look at three methods and their limits.',
    },
    'demo-5': {
      title: 'Write a revision quiz',
      description: 'Needs the comparison of note-taking methods first.',
    },
    'demo-6': {
      title: 'Review a sample configuration',
      description: 'Needs to know which example file to use.',
    },
    'demo-7': {
      title: 'Rename a sample project',
      description: 'Would change files, so it needs your approval.',
    },
    'demo-8': {
      title: 'Draft a packing list',
      description: 'Shows a completed task. There is no real result.',
    },
    'demo-9': {
      title: 'Run sample tests',
      description: 'Shows a failed task. Nothing was run.',
    },
    'demo-10': {
      title: 'Translate a sample menu',
      description: 'Shows a task that the owner cancelled.',
    },
  },
};

export type Messages = typeof enGB;
