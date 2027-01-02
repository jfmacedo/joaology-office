import type { FileArea, FileList, OfficeFile } from '@office/shared';
import { useSyncExternalStore } from 'react';
import { hrefOf } from '../app/navigation.ts';
import { loadFiles, type FileFailure } from '../services/files.ts';

/** What is chosen at first in the form for new files. */
export interface FilePreset {
  area?: FileArea;
  agentId?: string;
  taskId?: string;
}

type OpenDialog =
  { kind: 'new'; preset?: FilePreset } | { kind: 'file' | 'edit'; id: string };

interface FilesView {
  /** The memories of the employees are on the same page. */
  part: 'files' | 'memories';
  area: FileArea | '';
  /** Only the files that belong to this employee, or all. */
  agentId: string;
  dialog?: OpenDialog | undefined;
}

export interface FileStoreState {
  /** Missing until the backend has answered. */
  list?: FileList | undefined;
  /** False while files may have changed without being reported. */
  current: boolean;
  view: FilesView;
}

const NEW: FileStoreState = {
  current: false,
  view: { part: 'files', area: '', agentId: '' },
};

/**
 * What the backend knows about the CEO's files, without their contents.
 * Nothing is saved in the browser.
 */
export function createFileStore() {
  let state = NEW;
  /** Only the answer to the latest question counts. */
  let question = 0;
  const listeners = new Set<() => void>();

  const update = (change: Partial<FileStoreState>) => {
    state = { ...state, ...change };
    for (const listener of listeners) listener();
  };

  const show = (view: Partial<FilesView>) => {
    update({ view: { ...state.view, ...view } });
  };

  return {
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    getState: () => state,

    /** After connecting, and whenever something has changed. */
    async load(): Promise<FileFailure | undefined> {
      const own = ++question;
      const answer = await loadFiles();
      if (own !== question) return undefined;
      if (typeof answer === 'string') {
        update({ current: false });
        return answer;
      }
      update({ list: answer, current: true });
      return undefined;
    },

    /** What was shown stays, but may be out of date. */
    disconnect: () => {
      question++;
      update({ current: false });
    },

    show,

    /** For signing out. */
    reset: () => {
      question++;
      update({ ...NEW, list: undefined });
    },
  };
}

export const fileStore = createFileStore();

/** Opens the Files page from another one. */
export function openFiles(view: Partial<FilesView>) {
  fileStore.show({
    part: 'files',
    area: '',
    agentId: '',
    dialog: undefined,
    ...view,
  });
  window.location.hash = hrefOf('files');
}

export function useFileState(): FileStoreState {
  return useSyncExternalStore(
    fileStore.subscribe,
    fileStore.getState,
    fileStore.getState,
  );
}

/** Every file of one task. */
export const filesOf = (
  list: FileList | undefined,
  taskId: string,
): readonly OfficeFile[] =>
  list?.files.filter(({ taskIds }) => taskIds.includes(taskId)) ?? [];
