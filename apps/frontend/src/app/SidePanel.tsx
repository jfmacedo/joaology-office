import type { ReactNode } from 'react';
import { usePreference } from '../config/usePreference.ts';
import { useI18n } from '../i18n/I18n.ts';
import { Icon } from './Icon.tsx';
import { PANEL_LIMITS } from './panelSize.ts';
import { ResizeHandle } from './ResizeHandle.tsx';
import { usePanelOpen } from './usePanelOpen.ts';

interface SidePanelProps {
  id: 'directory' | 'profile';
  side: 'left' | 'right';
  children: ReactNode;
}

/**
 * A panel beside the office that can be collapsed and resized. Dragging
 * its edge redraws nothing else in React.
 */
export function SidePanel({ id, side, children }: SidePanelProps) {
  const { t } = useI18n();
  const labels = t.panels[id];
  const [open, setOpen] = usePanelOpen(id);
  const [width, setWidth] = usePreference(`${id}Size`);
  const label = open ? labels.collapse : labels.expand;
  const pointsLeft = open === (side === 'left');
  return (
    <aside
      className="side-panel"
      data-side={side}
      data-open={open}
      aria-labelledby={`${id}-title`}
      style={open ? { width } : undefined}
    >
      <div className="panel-header">
        <h2 id={`${id}-title`} className={open ? undefined : 'visually-hidden'}>
          {labels.title}
        </h2>
        <button
          type="button"
          className="icon-button"
          aria-label={label}
          title={label}
          aria-expanded={open}
          aria-controls={id}
          onClick={() => {
            setOpen(!open);
          }}
        >
          <Icon name={pointsLeft ? 'chevrons-left' : 'chevrons-right'} />
        </button>
      </div>
      <div id={id} className="panel-body" hidden={!open}>
        {children}
      </div>
      {open && (
        <ResizeHandle
          side={side}
          label={labels.size}
          controls={id}
          size={width}
          limits={PANEL_LIMITS[id]}
          onChange={setWidth}
        />
      )}
    </aside>
  );
}
