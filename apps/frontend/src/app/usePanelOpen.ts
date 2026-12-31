import { usePreference } from '../config/usePreference.ts';

export type PanelName = 'sidebar' | 'directory' | 'profile' | 'activity';

/**
 * Smaller windows start without some panels, to leave room for the office.
 * Decided once, so nothing opens or closes while the window is resized.
 */
const automatic = new Map<PanelName, boolean>();

function opensAtStart(panel: PanelName): boolean {
  const { innerWidth = Infinity, innerHeight = Infinity } =
    typeof window === 'undefined' ? {} : window;
  switch (panel) {
    case 'sidebar':
      return innerWidth >= 1600;
    case 'directory':
      return innerWidth >= 900;
    case 'profile':
      return innerWidth >= 1200;
    case 'activity':
      return innerHeight >= 760;
  }
}

/** Whether a panel is open: as the owner chose, or else by the window size. */
export function usePanelOpen(panel: PanelName) {
  const [choice, change] = usePreference(`${panel}Open`);
  let open = choice ?? automatic.get(panel);
  if (open === undefined) {
    open = opensAtStart(panel);
    automatic.set(panel, open);
  }
  return [open, change] as const;
}
