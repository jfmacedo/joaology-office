import { use, useEffect } from 'react';
import { SessionContext } from '../auth/useSession.ts';
import {
  loadInterfaceSettings,
  saveInterfaceSettings,
} from '../services/interfaceSettings.ts';
import { preferences } from './preferences.ts';

/** Dragging an edge changes a size many times. */
const PAUSE = 1_000;

/**
 * Keeps a copy of the browser's settings in the office, so that backups
 * include them. The browser takes the copy over only if it has none itself,
 * for example on another Mac, or after a restore.
 */
export function useSettingsCopy() {
  const { csrfToken } = use(SessionContext);
  useEffect(() => {
    let closed = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let unsubscribe = () => {};
    let saved: string | undefined;

    const save = () => {
      const values = preferences.saved();
      const text = JSON.stringify(values);
      if (closed || text === saved) return;
      void saveInterfaceSettings(values, csrfToken).then((done) => {
        if (done) saved = text;
      });
    };

    void loadInterfaceSettings().then((copy) => {
      // Without an answer it must not be overwritten.
      if (closed || !copy) return;
      const isNew = Object.keys(preferences.saved()).length === 0;
      if (copy.values && (copy.restored || isNew)) {
        preferences.takeOver(copy.values);
      }
      if (!copy.restored) saved = JSON.stringify(copy.values);
      save();
      unsubscribe = preferences.subscribe(() => {
        clearTimeout(timer);
        timer = setTimeout(save, PAUSE);
      });
    });
    return () => {
      closed = true;
      clearTimeout(timer);
      unsubscribe();
    };
  }, [csrfToken]);
}
