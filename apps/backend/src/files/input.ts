import {
  isFileArea,
  isSafePath,
  MOST_TASKS_OF_FILE,
  type FileChange,
  type FileDetails,
  type NewFile,
  type ResultFile,
} from '@office/shared';
import { asObject, isId } from '../tasks/input.ts';

function readPath(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const path = value.normalize('NFC');
  return isSafePath(path) ? path : undefined;
}

/** Whether the employee and the tasks exist is checked with the stored ones. */
function readDetails(given: Record<string, unknown>): FileDetails | undefined {
  const { path: givenPath, area, agentId, taskIds, ...others } = given;
  const path = readPath(givenPath);
  if (
    Object.keys(others).length > 0 ||
    path === undefined ||
    !isFileArea(area) ||
    !(
      agentId === null ||
      (typeof agentId === 'string' && agentId.length <= 40)
    ) ||
    !Array.isArray(taskIds) ||
    taskIds.length > MOST_TASKS_OF_FILE ||
    !taskIds.every(isId)
  ) {
    return undefined;
  }
  return { path, area, agentId, taskIds: [...new Set(taskIds)] };
}

/** From the header of an upload. */
export function readNewFile(header: string | undefined): NewFile | undefined {
  let value: unknown;
  try {
    value = JSON.parse(decodeURIComponent(header ?? ''));
  } catch {
    return undefined;
  }
  const { id, ...others } = asObject(value);
  const details = readDetails(others);
  return isId(id) && details ? { id, ...details } : undefined;
}

export function readFileChange(value: unknown): FileChange | undefined {
  const { version, ...others } = asObject(value);
  const details = readDetails(others);
  return typeof version === 'number' && Number.isSafeInteger(version) && details
    ? { version, ...details }
    : undefined;
}

export function readResultFile(value: unknown): ResultFile | undefined {
  const { id, taskId, attempt, path: given, ...others } = asObject(value);
  const path = readPath(given);
  return Object.keys(others).length === 0 &&
    isId(id) &&
    isId(taskId) &&
    typeof attempt === 'number' &&
    Number.isSafeInteger(attempt) &&
    path !== undefined
    ? { id, taskId, attempt, path }
    : undefined;
}
