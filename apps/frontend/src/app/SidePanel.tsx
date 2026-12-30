import { useRef, useState, type ReactNode } from 'react';
import { Icon } from './Icon.tsx';
import {
  draggedWidth,
  widthForKey,
  type PanelLimits,
  type PanelSide,
} from './panelSize.ts';

interface SidePanelProps {
  id: string;
  title: string;
  side: PanelSide;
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
  title,
  side,
  limits,
  startOpen,
  children,
}: SidePanelProps) {
  const [open, setOpen] = useState(startOpen);
  const [width, setWidth] = useState(limits.start);
  const dragRef = useRef<{ x: number; width: number }>(null);
  const label = `${open ? 'Collapse' : 'Expand'} ${title.toLowerCase()}`;
  const pointsLeft = open === (side === 'left');
  const endDrag = () => {
    dragRef.current = null;
  };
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
          {title}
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
        <div
          className="resize-handle"
          role="separator"
          tabIndex={0}
          aria-label={`Width of ${title.toLowerCase()}`}
          aria-orientation="vertical"
          aria-controls={id}
          aria-valuenow={width}
          aria-valuemin={limits.min}
          aria-valuemax={limits.max}
          title="Drag to resize. Double-click to reset."
          onKeyDown={(event) => {
            const next = widthForKey(side, width, event.key, limits);
            if (next === undefined) return;
            event.preventDefault();
            setWidth(next);
          }}
          onDoubleClick={() => {
            setWidth(limits.start);
          }}
          onPointerDown={(event) => {
            if (event.button !== 0) return;
            event.currentTarget.setPointerCapture(event.pointerId);
            dragRef.current = { x: event.clientX, width };
          }}
          onPointerMove={({ clientX }) => {
            const from = dragRef.current;
            if (!from) return;
            setWidth(draggedWidth(side, from.width, clientX - from.x, limits));
          }}
          onPointerUp={endDrag}
          onPointerCancel={endDrag}
          onLostPointerCapture={endDrag}
        />
      )}
    </aside>
  );
}
