/**
 * `GET` lists the files and `POST` adds one. Below it, by the file's ID:
 * `PATCH` and `DELETE` on the address itself, and `GET` on /content. `POST` on
 * /from-task keeps the result of a task as a file.
 */
export const FILES_PATH = '/api/files';

/** The details of an upload, as encoded JSON. The body is the file itself. */
export const FILE_DETAILS_HEADER = 'x-file-details';

export const LARGEST_FILE = 25 * 1024 * 1024;
export const LONGEST_PATH = 300;
/** Tasks that one file can belong to. */
export const MOST_TASKS_OF_FILE = 50;

/**
 * Where a file is, which decides who may read it. All but the first are the
 * scopes of `file.read` in the permissions of the employees.
 */
export const FILE_AREAS = [
  /** Nobody but the CEO. No permission can name it. */
  'ceo-private',
  /** Only the one employee whom the file belongs to. */
  'own-workspace',
  'approved-summaries',
  'finance-documents',
  'academic-documents',
  'language-records',
  'research-documents',
  'project-code',
  'security-logs',
] as const;
export type FileArea = (typeof FILE_AREAS)[number];

/**
 * What can be kept, by its ending. Nothing in here is a program, and pages and
 * pictures that can hold a script, such as HTML and SVG, are missing.
 */
const TYPES = {
  txt: 'text',
  md: 'markdown',
  csv: 'csv',
  json: 'json',
  pdf: 'pdf',
  docx: 'word',
  xlsx: 'excel',
  pptx: 'powerpoint',
  png: 'png',
  jpg: 'jpeg',
  jpeg: 'jpeg',
  webp: 'webp',
  gif: 'gif',
} as const;
export type FileType = (typeof TYPES)[keyof typeof TYPES];

export const FILE_ENDINGS = Object.keys(TYPES) as (keyof typeof TYPES)[];

export const isTextType = (type: FileType) =>
  type === 'text' || type === 'markdown' || type === 'csv' || type === 'json';
export const isPictureType = (type: FileType) =>
  type === 'png' || type === 'jpeg' || type === 'webp' || type === 'gif';

/** From the ending only. The backend also checks the content. */
export function typeOfFile(path: string): FileType | undefined {
  const ending = /[^/]\.([a-z\d]+)$/i.exec(path)?.[1]?.toLowerCase();
  return FILE_ENDINGS.some((one) => one === ending)
    ? TYPES[ending as keyof typeof TYPES]
    : undefined;
}

/**
 * A plain relative path. Hidden files are refused too, because they often hold
 * settings and secrets.
 */
export const isSafePath = (path: string): boolean =>
  path.length <= LONGEST_PATH &&
  path === path.normalize('NFC') &&
  !/[\p{C}\\:%]/u.test(path) &&
  path
    .split('/')
    .every(
      (part) => part !== '' && part === part.trim() && !/^[.~]|\.$/.test(part),
    );

/** Makes the name of a file on this computer acceptable. */
export function cleanFileName(name: string): string {
  const [, start = '', ending = ''] = /^(.*?)(\.[^.]*)?$/su.exec(name) ?? [];
  const clean = (text: string) =>
    text.normalize('NFC').replaceAll(/[\p{C}\\/:%]+/gu, '-');
  const front = Array.from(clean(start).replace(/^[\s.~]+/, ''))
    .slice(0, 120)
    .join('')
    .replace(/[\s.]+$/, '');
  return `${front || 'file'}${clean(ending).trim()}`;
}

export const fileNameOf = (path: string) =>
  path.slice(path.lastIndexOf('/') + 1);
/** Empty for a file that is in no folder. */
export const folderOf = (path: string) =>
  path.slice(0, Math.max(path.lastIndexOf('/'), 0));
export const pathOf = (folder: string, name: string) =>
  folder ? `${folder}/${name}` : name;

/** What the CEO decides about a file. */
export interface FileDetails {
  /** The name, with folders before it. Only a label, never a real path. */
  path: string;
  area: FileArea;
  /** Whom it belongs to. Must be somebody who may read it. */
  agentId: string | null;
  taskIds: readonly string[];
}

/** `id` comes from the page, so that sending it twice adds one file. */
export type NewFile = { id: string } & FileDetails;

/** `version` is the one that the CEO has seen. */
export type FileChange = { version: number } & FileDetails;

/** Keeps the text that one attempt of a task has left. */
export interface ResultFile {
  id: string;
  taskId: string;
  attempt: number;
  path: string;
}

/** For a file that an AI has made, now or later. */
export interface GeneratedBy {
  model?: string;
  /** Invented by the mock for tests. Must always be labelled. */
  simulated: boolean;
  /** False if the AI could not finish it. */
  complete: boolean;
}

export interface OfficeFile extends FileDetails {
  id: string;
  type: FileType;
  /** Bytes. */
  size: number;
  /** Missing for a file that the CEO has added. */
  generated?: GeneratedBy;
  version: number;
  createdAt: number;
  updatedAt: number;
}

/** An employee who may read an area. */
export interface FileReader {
  agentId: string;
  /** Only when the CEO agrees each time. */
  needsApproval: boolean;
}

export type FileAccess = Readonly<Record<FileArea, readonly FileReader[]>>;

export interface FileList {
  files: readonly OfficeFile[];
  /** Follows the permissions of the employees. */
  access: FileAccess;
}

/** Everyone but the CEO who may read this file. */
export function readersOf(
  { area, agentId }: Pick<FileDetails, 'area' | 'agentId'>,
  access: FileAccess,
): readonly FileReader[] {
  if (area === 'ceo-private') return [];
  return area === 'own-workspace'
    ? access[area].filter((one) => one.agentId === agentId)
    : access[area];
}

/** Files that one message or task can be given. */
export const MOST_ATTACHED = 3;
/**
 * Characters of all attached files together. Tables with many numbers are cut
 * earlier, because a model needs more room for them.
 */
export const LONGEST_ATTACHED = 5_000;

/** A file that the CEO has attached, or that has gone into a text. */
export interface UsedFile {
  /** Null if it was deleted. Its name is then unknown too. */
  id: string | null;
  /** The one that was read. Missing if it wasn't read. */
  version?: number;
  /** Something was cut off or left out. */
  shortened?: boolean;
  /** It came with the text of a colleague. */
  indirect?: boolean;
}

/**
 * Whether this employee can be given the file now. `withApproval` is only for
 * tasks, which ask the CEO before each attempt.
 */
export const canAttach = (
  file: Pick<OfficeFile, 'area' | 'agentId' | 'type'>,
  agentId: string,
  access: FileAccess,
  withApproval = false,
): boolean =>
  isTextType(file.type) &&
  readersOf(file, access).some(
    (one) => one.agentId === agentId && (withApproval || !one.needsApproval),
  );

type Unknown = Record<string, unknown>;

function isObject(value: unknown): value is Unknown {
  return typeof value === 'object' && value !== null;
}

export const isFileArea = (value: unknown): value is FileArea =>
  FILE_AREAS.some((one) => one === value);

const isGenerated = (value: unknown) =>
  isObject(value) &&
  (value.model === undefined || typeof value.model === 'string') &&
  typeof value.simulated === 'boolean' &&
  typeof value.complete === 'boolean';

/** Validates untrusted data before it is used. */
export function isOfficeFile(value: unknown): value is OfficeFile {
  return (
    isObject(value) &&
    typeof value.id === 'string' &&
    typeof value.path === 'string' &&
    isSafePath(value.path) &&
    typeOfFile(value.path) === value.type &&
    typeof value.size === 'number' &&
    isFileArea(value.area) &&
    (value.agentId === null || typeof value.agentId === 'string') &&
    Array.isArray(value.taskIds) &&
    value.taskIds.every((one) => typeof one === 'string') &&
    (value.generated === undefined || isGenerated(value.generated)) &&
    typeof value.version === 'number' &&
    typeof value.createdAt === 'number' &&
    typeof value.updatedAt === 'number'
  );
}

export const isUsedFile = (value: unknown): value is UsedFile =>
  isObject(value) &&
  (value.id === null || typeof value.id === 'string') &&
  (value.version === undefined || typeof value.version === 'number') &&
  (value.shortened === undefined || typeof value.shortened === 'boolean') &&
  (value.indirect === undefined || typeof value.indirect === 'boolean');

const isReader = (value: unknown) =>
  isObject(value) &&
  typeof value.agentId === 'string' &&
  typeof value.needsApproval === 'boolean';

export function isFileList(value: unknown): value is FileList {
  if (!isObject(value) || !isObject(value.access)) return false;
  const { files, access } = value;
  return (
    Array.isArray(files) &&
    files.every(isOfficeFile) &&
    FILE_AREAS.every((area) => {
      const readers = access[area];
      return Array.isArray(readers) && readers.every(isReader);
    })
  );
}
