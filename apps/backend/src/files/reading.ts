import {
  fileNameOf,
  isTextType,
  LONGEST_ATTACHED,
  type FileArea,
  type OfficeFile,
} from '@office/shared';
import type { OwnLanguage } from '../agents/instructions.ts';
import { NO_AUDIT, type Recorder } from '../audit/recorder.ts';
import type { DenialReason, Gateway } from '../security/gateway.ts';
import { looksLikeSecret } from '../security/secrets.ts';
import type { Files } from './files.ts';
import { decode, readableTexts, type FileText } from './prompt.ts';

/** Not for this employee or gone, or nothing in it can be used. */
export type FileProblem = 'file_revoked' | 'file_unusable';

export interface ReadFile extends FileText {
  id: string;
  version: number;
  area: FileArea;
}

/** Who reads, and for which task or conversation. Set by the backend. */
export interface Reader {
  agentId: string;
  workId: string;
  /** Otherwise it is a task. */
  isConversation?: boolean;
  /** For a part of another task. */
  missionId?: string | undefined;
}

interface Refusal {
  reason:
    DenialReason | 'approval_required' | 'file_revoked' | 'memory_revoked';
  scope?: FileArea;
}
const GONE: Refusal = { reason: 'file_revoked' };

/** Files that the CEO has approved, each exactly as it was then. */
export type Approved = ReadonlyMap<string, string>;
export const NONE_APPROVED: Approved = new Map();

/** A file for which only the approval of the CEO is missing. */
export interface Protected {
  fileId: string;
  version: number;
  /** Changes with the version and the content. */
  print: string;
  /** What the gateway and the CEO decide about. */
  modelText: string;
}

interface ReadingOptions {
  files: Pick<Files, 'find' | 'content' | 'sourcesOf' | 'identityOf'>;
  gateway: Gateway;
  /** Whether somebody may know these memories now. */
  mayUseMemories: (agentId: string, ids: readonly string[]) => boolean;
  audit?: Recorder;
}

const requestFor = ({ area, path }: Pick<OfficeFile, 'area' | 'path'>) =>
  JSON.stringify({ tool: 'file.read', parameters: { area, path } });

/** Less would say nothing, so a long message gets a little more room. */
const LEAST_ROOM = 1_000;

/**
 * The only way in which the words of a file reach an employee. The CEO chooses
 * the files: nobody can look for one or ask for it. Each time, the gateway
 * decides with the permissions of that moment. What needs an approval is open
 * only for whoever names it as approved, and that is only a task.
 */
export function createReading({
  files,
  gateway,
  mayUseMemories,
  audit = NO_AUDIT,
}: ReadingOptions) {
  /** Undefined if it may be read now. */
  function refusalOf(
    reader: Reader,
    id: string | null,
    seen: readonly string[] = [],
  ): Pick<Refusal, 'reason' | 'scope'> | undefined {
    // Nobody can say who might read what was deleted.
    if (id === null || seen.includes(id)) return GONE;
    try {
      const file = files.find(id);
      return file ? refusalFor(reader, file, seen) : GONE;
    } catch {
      return GONE;
    }
  }

  function refusalFor(
    reader: Reader,
    file: OfficeFile,
    seen: readonly string[],
  ): Pick<Refusal, 'reason' | 'scope'> | undefined {
    const { agentId, workId } = reader;
    const { id, area: scope } = file;
    const decision = gateway.decide(
      { agentId, taskId: workId },
      requestFor(file),
    );
    if (decision.outcome === 'denied') {
      return { reason: decision.reason, scope };
    }
    // Said last, because an approval can't replace anything else.
    const missing =
      decision.outcome === 'allowed'
        ? undefined
        : ({ reason: 'approval_required', scope } as const);
    if (scope !== 'own-workspace') return missing;
    if (file.agentId !== agentId) return { reason: 'out_of_scope', scope };
    // A kept result can repeat what it was made of. Only the CEO releases it,
    // by moving it to an area that others share.
    const { fileIds, memoryIds } = files.sourcesOf(id);
    if (fileIds.some((one) => refusalOf(reader, one, [...seen, id]))) {
      return { reason: 'file_revoked', scope };
    }
    return memoryIds.length === 0 || mayUseMemories(agentId, memoryIds)
      ? missing
      : { reason: 'memory_revoked', scope };
  }

  const printOf = (id: string) => {
    const file = files.identityOf(id);
    return file && `${String(file.version)} ${file.checksum}`;
  };

  /** The same, if the CEO has approved some of them. */
  function problemOf(reader: Reader, id: string | null, approved: Approved) {
    const refusal = refusalOf(reader, id);
    if (refusal?.reason !== 'approval_required' || id === null) return refusal;
    try {
      const print = approved.get(id);
      return print !== undefined && print === printOf(id) ? undefined : refusal;
    } catch {
      return GONE;
    }
  }

  const mayReadAll = (
    reader: Reader,
    ids: readonly (string | null)[],
    approved = NONE_APPROVED,
  ) => ids.every((id) => !problemOf(reader, id, approved));

  /** Those for which an approval is missing, and nothing else. */
  const toApprove = (
    reader: Reader,
    ids: readonly (string | null)[],
  ): Protected[] =>
    ids.flatMap((fileId) => {
      if (
        fileId === null ||
        refusalOf(reader, fileId)?.reason !== 'approval_required'
      ) {
        return [];
      }
      const file = files.find(fileId);
      const print = printOf(fileId);
      if (!file || print === undefined) return [];
      const { version } = file;
      return [{ fileId, version, print, modelText: requestFor(file) }];
    });

  /** In this order, and all or nothing. `room` is for all of them together. */
  function read(
    reader: Reader,
    ids: readonly (string | null)[],
    language: OwnLanguage,
    room = LONGEST_ATTACHED,
    approved = NONE_APPROVED,
  ): readonly ReadFile[] | FileProblem {
    if (ids.length === 0) return [];
    // First all permissions, so that nothing is opened in vain.
    for (const fileId of ids) {
      const refusal = problemOf(reader, fileId, approved);
      if (!refusal) continue;
      const { agentId, workId, isConversation, missionId } = reader;
      audit.record({
        type: 'tool-refused',
        agentId,
        ...(isConversation ? { conversationId: workId } : { taskId: workId }),
        ...(missionId !== undefined && { missionId }),
        tool: 'file.read',
        ...(fileId !== null && { fileId }),
        ...refusal,
      });
      return 'file_revoked';
    }
    const opened: {
      id: string;
      version: number;
      area: FileArea;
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
        area: file.area,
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
    return opened.map(({ id, version, area }, index) => ({
      id,
      version,
      area,
      ...(texts[index] as FileText),
    }));
  }

  return {
    /** Whether the CEO only has to approve it, and nothing else is missing. */
    onlyNeedsApproval: (reader: Reader, id: string) =>
      refusalOf(reader, id)?.reason === 'approval_required',
    mayReadAll,
    toApprove,
    read,
    /**
     * Why the CEO can't attach these for somebody now, if there is a reason. A
     * task can also have those for which it will ask.
     */
    problemWith(
      reader: Reader,
      ids: readonly (string | null)[],
      { canAsk = false } = {},
    ): FileProblem | undefined {
      const approved = new Map(
        canAsk
          ? toApprove(reader, ids).map(({ fileId, print }) => [fileId, print])
          : [],
      );
      const result = read(reader, ids, 'en', undefined, approved);
      return typeof result === 'string' ? result : undefined;
    },
  };
}

export type Reading = ReturnType<typeof createReading>;

/** For an office without files, such as in tests. */
export const NO_FILES: Reading = {
  onlyNeedsApproval: () => false,
  toApprove: () => [],
  mayReadAll: (_reader, ids) => ids.length === 0,
  read: (_reader, ids) => (ids.length === 0 ? [] : 'file_revoked'),
  problemWith: (_reader, ids) =>
    ids.length === 0 ? undefined : 'file_revoked',
};
