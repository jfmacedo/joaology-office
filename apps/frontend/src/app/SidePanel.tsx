import { useState, type ReactNode } from 'react';
import type { Messages } from '../i18n/en-GB.ts';
import { Icon } from './Icon.tsx';
import type { PanelLimits } from './panelSize.ts';
import { ResizeHandle } from './ResizeHandle.tsx';

interface SidePanelProps {
  id: string;
  labels: Messages['panels']['directory'];
  side: 'left' | 'right';
  limits: PanelLimits;
  startOpen: boolean;
  children: ReactNode;
}

/**
 * A panel beside the office that can be collapsed and resized. It keeps its
 * own size, so dragging its edge redraws nothing else in React.
 */
export function SidePanel({
  id,
  labels,
  side,
  limits,
  startOpen,
  children,
}: SidePanelProps) {
  const [open, setOpen] = useState(startOpen);
  const [width, setWidth] = useState(limits.start);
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
          limits={limits}
          onChange={setWidth}
        />
      )}
    </aside>
  );
}
