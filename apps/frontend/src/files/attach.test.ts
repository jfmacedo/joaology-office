import {
  FILE_AREAS,
  type FileArea,
  type OfficeFile,
  type Task,
} from '@office/shared';
import { createElement, type ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { I18N, I18nContext } from '../i18n/I18n.ts';
import type { Locale } from '../i18n/locales.ts';
import { TaskForm } from '../tasks/TaskForm.tsx';
import { taskProblemText } from '../tasks/TaskParts.tsx';
import { addTask } from '../services/tasks.ts';
import { FilePicker, UsedFiles } from './FilePicker.tsx';
import { fileStore } from './fileStore.ts';
import { TaskFiles } from './TaskFiles.tsx';

const WILL = 'agent-02';
const fileOf = (
  id: string,
  path: string,
  area: FileArea = 'finance-documents',
  agentId: string | null = null,
): OfficeFile => ({
  id,
  path,
  type: path.endsWith('.pdf') ? 'pdf' : path.endsWith('.csv') ? 'csv' : 'text',
  size: 1,
  area,
  agentId,
  taskIds: [],
  version: 1,
  createdAt: 1,
  updatedAt: 1,
});
const FILES = [
  fileOf('rent', 'Home/Rent.csv'),
  fileOf('scan', 'Scan.pdf'),
  fileOf('mine', 'Private.txt', 'ceo-private'),
  fileOf('hers', 'Plan.txt', 'own-workspace', 'agent-01'),
  fileOf('study', 'Study.txt', 'academic-documents'),
  fileOf('asks', 'Summary.txt', 'approved-summaries'),
];

const reply = (body: unknown, status = 200) => {
  vi.stubGlobal('fetch', () =>
    Promise.resolve(new Response(JSON.stringify(body), { status })),
  );
};
beforeEach(async () => {
  const may = (needsApproval: boolean) => [{ agentId: WILL, needsApproval }];
  const access = Object.fromEntries(FILE_AREAS.map((area) => [area, []]));
  reply({
    files: FILES,
    access: {
      ...access,
      'finance-documents': may(false),
      'own-workspace': may(false),
      'approved-summaries': may(true),
    },
  });
  await fileStore.load();
});
afterEach(() => {
  vi.unstubAllGlobals();
  fileStore.reset();
});

const render = (node: ReactNode, locale: Locale = 'en-GB') =>
  renderToStaticMarkup(
    createElement(I18nContext, { value: I18N[locale] }, node),
  );
const picker = (
  value: string[],
  { agentId = WILL, locale }: { agentId?: string; locale?: Locale } = {},
) =>
  render(
    createElement(FilePicker, { agentId, value, onChange: () => {} }),
    locale,
  );

describe('choosing files for an employee', () => {
  it('offers only text files that this employee may read now', () => {
    const markup = picker([]);
    expect(markup).toContain('Home/Rent.csv');
    for (const { path } of FILES.slice(1)) {
      expect(markup).not.toContain(path);
    }
    expect(markup).toContain('3 files and 5,000 characters');
  });

  it('offers files that need an approval only in a task, and says so', () => {
    const inTask = (value: string[], locale?: Locale) =>
      render(
        createElement(FilePicker, {
          agentId: WILL,
          value,
          onChange: () => {},
          withApproval: true,
        }),
        locale,
      );
    expect(picker([])).not.toContain('Summary.txt');
    expect(picker(['asks'])).toContain('Will may not read this now');
    expect(inTask([])).toContain('Summary.txt');
    expect(inTask([])).not.toContain('Private.txt');
    expect(inTask(['asks'])).toContain('asks for your approval each time');
    expect(inTask(['asks'])).not.toContain('may not read');
    expect(inTask(['asks'], 'pt-BR')).toContain('pede sua aprovação');
    expect(inTask(['rent'])).not.toContain('approval');
    expect(inTask(['study'])).toContain('Will may not read this now');
  });

  it('has no field for a path or for a file of the computer', () => {
    expect(picker([])).not.toContain('<input');
  });

  it('offers no more than three, and no file twice', () => {
    expect(picker(['rent'])).not.toContain('<select');
    expect(picker(['a', 'b', 'c'])).not.toContain('<select');
  });

  it('marks what may no longer be read, and what is gone', () => {
    const markup = picker(['study', 'gone']);
    expect(markup).toContain('Study.txt');
    expect(markup).toContain('deleted file');
    expect(markup.match(/Will may not read this now/g)).toHaveLength(2);
    expect(picker(['rent'])).not.toContain('may not read');
  });

  it('says when nobody is chosen, or nothing can be read', () => {
    expect(picker([], { agentId: '' })).toContain('Choose the employee first');
    expect(picker([], { agentId: 'agent-03' })).toContain(
      'no text, Markdown, CSV or JSON file that Julia may read',
    );
    expect(picker([], { locale: 'pt-BR' })).toContain('5.000 caracteres');
  });
});

describe('the files behind a text', () => {
  it('are named with how they were used', () => {
    const files = [
      { id: 'rent', version: 1, shortened: true },
      { id: null, version: 1, indirect: true },
      { id: 'study' },
    ];
    const markup = render(createElement(UsedFiles, { files }));
    expect(markup).toBe(
      'Files read: Home/Rent.csv (not complete) · deleted file (through a colleague). Attached, not read: Study.txt.',
    );
    expect(render(createElement(UsedFiles, { files }), 'pt-BR')).toContain(
      'arquivo excluído (por meio de um colega)',
    );
  });
});

describe('a task with files', () => {
  const task: Task = {
    id: 'one',
    title: 'Look',
    description: '',
    assigneeId: WILL,
    priority: 'medium',
    dueAt: null,
    state: 'draft',
    version: 1,
    createdAt: 1,
    updatedAt: 1,
    files: ['rent', null],
  };

  it('shows them in the form and with the task', () => {
    const form = render(createElement(TaskForm, { task, onClose: () => {} }));
    expect(form).toContain('Files to read');
    expect(form).toContain('Home/Rent.csv');
    const shown = render(
      createElement(TaskFiles, {
        task,
        execution: undefined,
        onLeave: () => {},
      }),
    );
    expect(shown).toContain('Will reads for this task:');
    expect(shown).toContain('deleted file');
  });

  it.each(['en-GB', 'pt-BR'] as const)('explains problems in %s', (locale) => {
    const { t } = I18N[locale];
    for (const problem of ['file_revoked', 'file_unusable'] as const) {
      expect(taskProblemText(t, { state: 'failed', problem })).toBe(
        t.tasks.problems[problem],
      );
      expect(t.chat.problems[problem]).toBeTruthy();
    }
    for (const problem of ['approval_denied', 'approval_ended'] as const) {
      expect(taskProblemText(t, { state: 'waiting_input', problem })).toBe(
        t.tasks.problems[problem],
      );
    }
    expect(taskProblemText(t, { state: 'failed', problem: 'local_only' })).toBe(
      t.chat.problems.local_only,
    );
  });

  it.each([
    ['no_access', 'file_refused'],
    ['file_unusable', 'file_unusable'],
  ])('tells why it was not saved: %s', async (error, failure) => {
    reply({ error }, 409);
    const { title, description, assigneeId, priority, dueAt } = task;
    const content = { title, description, assigneeId, priority, dueAt };
    expect(
      await addTask(
        { id: 'one', ...content, language: 'en-GB', start: false },
        'token',
      ),
    ).toBe(failure);
  });
});
