import { describe, expect, it } from 'vitest';
import {
  cleanFileName,
  FILE_AREAS,
  fileNameOf,
  folderOf,
  isFileList,
  isOfficeFile,
  isSafePath,
  pathOf,
  readersOf,
  typeOfFile,
  type FileAccess,
} from './files.ts';

const file = {
  id: 'one',
  path: 'a/b.txt',
  type: 'text',
  size: 1,
  area: 'ceo-private',
  agentId: null,
  taskIds: [],
  version: 1,
  createdAt: 1,
  updatedAt: 1,
};
const access = {
  ...Object.fromEntries(FILE_AREAS.map((area) => [area, []])),
  'own-workspace': [
    { agentId: 'agent-01', needsApproval: false },
    { agentId: 'agent-02', needsApproval: false },
  ],
} as unknown as FileAccess;

describe('names of files', () => {
  it.each([
    ['Plan.PDF', 'Plan.PDF'],
    ['Orc\u0327amento.csv', 'Orçamento.csv'],
    ['Screenshot 10:30.png', 'Screenshot 10-30.png'],
    ['../../etc/passwd.txt', '-..-etc-passwd.txt'],
    ['.hidden.txt', 'hidden.txt'],
    ['cod.\u202etxt.exe', 'cod.-txt.exe'],
    ['100% ready .md', '100- ready.md'],
    ['.txt', 'file.txt'],
    [`${'a'.repeat(400)}.txt`, `${'a'.repeat(120)}.txt`],
  ])('makes %j usable', (given, clean) => {
    expect(cleanFileName(given)).toBe(clean);
    expect(isSafePath(clean)).toBe(true);
  });

  it('are taken apart and put together', () => {
    for (const path of ['b.txt', 'a/b.txt', 'a/c/b.txt']) {
      expect(pathOf(folderOf(path), fileNameOf(path))).toBe(path);
    }
  });

  it('say what kind it is', () => {
    expect(typeOfFile('a/b.JPG')).toBe('jpeg');
    for (const path of ['a.exe', 'a.html', 'a.svg', 'txt', 'a.txt/b', '.txt']) {
      expect(typeOfFile(path), path).toBeUndefined();
    }
  });
});

describe('who may read', () => {
  it('is only the owner of a workspace', () => {
    const area = 'own-workspace';
    expect(readersOf({ area, agentId: 'agent-02' }, access)).toEqual([
      { agentId: 'agent-02', needsApproval: false },
    ]);
    expect(readersOf({ area, agentId: null }, access)).toEqual([]);
  });

  it('is nobody for a private file, whatever is reported', () => {
    const wrong = { ...access, 'ceo-private': access['own-workspace'] };
    expect(readersOf({ area: 'ceo-private', agentId: null }, wrong)).toEqual(
      [],
    );
  });
});

describe('reported files', () => {
  it('are checked', () => {
    expect(isFileList({ files: [file], access })).toBe(true);
    expect(isFileList({ files: [file], access: {} })).toBe(false);
    for (const change of [
      { path: '../b.txt' },
      { path: 'b.pdf' },
      { area: 'everything' },
      { size: '1' },
      { generated: { model: 'x' } },
    ]) {
      expect(isOfficeFile({ ...file, ...change })).toBe(false);
    }
  });
});
