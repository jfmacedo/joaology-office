import {
  fileNameOf,
  isTextType,
  LONGEST_ATTACHED,
  type OfficeFile,
} from '@office/shared';
import type { OwnLanguage } from '../agents/instructions.ts';
import type { Gateway } from '../security/gateway.ts';
import { looksLikeSecret } from '../security/secrets.ts';
import type { Files } from './files.ts';
import { decode, readableTexts, type FileText } from './prompt.ts';

/** Not for this employee or gone, or nothing in it can be used. */
export type FileProblem = 'file_revoked' | 'file_unusable';

export interface ReadFile extends FileText {
  id: string;
  version: number;
}

/** Who reads, and for which task or conversation. Set by the backend. */
export interface Reader {
  agentId: string;
  workId: string;
}

interface ReadingOptions {
  files: Pick<Files, 'find' | 'content' | 'sourcesOf'>;
  gateway: Gateway;
  /** Whether somebody may know these memories now. */
  mayUseMemories: (agentId: string, ids: readonly string[]) => boolean;
}

/** Less would say nothing, so a long message gets a little more room. */
const LEAST_ROOM = 1_000;

/**
 * The only way in which the words of a file reach an employee. The CEO chooses
 * the files: nobody can look for one or ask for it. Each time, the gateway
 * decides with the permissions of that moment.
 */
export function createReading({
  files,
  gateway,
  mayUseMemories,
}: ReadingOptions) {
  function isAllowed(
    { agentId, workId }: Reader,
    file: OfficeFile,
    seen: readonly string[],
  ): boolean {
    const { id, area, path } = file;
    const decision = gateway.decide(
      { agentId, taskId: workId },
      JSON.stringify({ tool: 'file.read', parameters: { area, path } }),
    );
    // What needs an approval each time stays closed until there are approvals.
    if (decision.outcome !== 'allowed') return false;
    if (area !== 'own-workspace') return true;
    if (file.agentId !== agentId) return false;
    // A kept result can repeat what it was made of. Only the CEO releases it,
    // by moving it to an area that others share.
    const { fileIds, memoryIds } = files.sourcesOf(id);
    return (
      fileIds.every((one) =>
        mayRead({ agentId, workId }, one, [...seen, id]),
      ) &&
      (memoryIds.length === 0 || mayUseMemories(agentId, memoryIds))
    );
  }

  function mayRead(
    reader: Reader,
    id: string | null,
    seen: readonly string[] = [],
  ): boolean {
    // Nobody can say who might read what was deleted.
    if (id === null || seen.includes(id)) return false;
    try {
      const file = files.find(id);
      return file !== undefined && isAllowed(reader, file, seen);
    } catch {
      return false;
    }
  }

  const mayReadAll = (reader: Reader, ids: readonly (string | null)[]) =>
    ids.every((id) => mayRead(reader, id));

  /** In this order, and all or nothing. `room` is for all of them together. */
  function read(
    reader: Reader,
    ids: readonly (string | null)[],
    language: OwnLanguage,
    room = LONGEST_ATTACHED,
  ): readonly ReadFile[] | FileProblem {
    if (ids.length === 0) return [];
    // First all permissions, so that nothing is opened in vain.
    if (!mayReadAll(reader, ids)) return 'file_revoked';
    const opened: {
      id: string;
      version: number;
      name: string;
      text: string;
    }[] = [];
    for (const id of ids) {
      const file = id === null ? undefined : files.find(id);
      if (!file) return 'file_revoked';
      if (!isTextType(file.type)) return 'file_unusable';
      const content = files.content(file.id);
      if (typeof content === 'string') return 'file_unusable';
      const name = fileNameOf(file.path);
      opened.push({
        id: file.id,
        version: file.version,
        name: looksLikeSecret(name) ? String(opened.length + 1) : name,
        text: decode(content),
      });
    }
    const texts = readableTexts(
      opened,
      Math.min(LONGEST_ATTACHED, Math.max(LEAST_ROOM, room)),
      language,
    );
    if (!texts) return 'file_unusable';
    return opened.map(({ id, version }, index) => ({
      id,
      version,
      ...(texts[index] as FileText),
    }));
  }

  return {
    mayReadAll,
    read,
    /** Why the CEO can't attach these for somebody now, if there is a reason. */
    problemWith(
      reader: Reader,
      ids: readonly (string | null)[],
    ): FileProblem | undefined {
      const result = read(reader, ids, 'en');
      return typeof result === 'string' ? result : undefined;
    },
  };
}

export type Reading = ReturnType<typeof createReading>;

/** For an office without files, such as in tests. */
export const NO_FILES: Reading = {
  mayReadAll: (_reader, ids) => ids.length === 0,
  read: (_reader, ids) => (ids.length === 0 ? [] : 'file_revoked'),
  problemWith: (_reader, ids) =>
    ids.length === 0 ? undefined : 'file_revoked',
};
