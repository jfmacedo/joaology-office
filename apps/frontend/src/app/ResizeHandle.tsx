import { useRef } from 'react';
import { useI18n } from '../i18n/I18n.ts';
import {
  draggedSize,
  sizeForKey,
  type PanelLimits,
  type PanelSide,
} from './panelSize.ts';

interface ResizeHandleProps {
  side: PanelSide;
  label: string;
  /** ID of what is resized. */
  controls: string;
  size: number;
  limits: PanelLimits;
  onChange: (size: number) => void;
}

/** The inner edge of a panel: drag it, use the arrow keys or double-click. */
export function ResizeHandle({
  side,
  label,
  controls,
  size,
  limits,
  onChange,
}: ResizeHandleProps) {
  const { t } = useI18n();
  const dragRef = useRef<{ at: number; size: number }>(null);
  const endDrag = () => {
    dragRef.current = null;
  };
  const position = (event: { clientX: number; clientY: number }) =>
    side === 'bottom' ? event.clientY : event.clientX;
  return (
    <div
      className="resize-handle"
      data-side={side}
      role="separator"
      tabIndex={0}
      aria-label={label}
      aria-orientation={side === 'bottom' ? 'horizontal' : 'vertical'}
      aria-controls={controls}
      aria-valuenow={size}
      aria-valuemin={limits.min}
      aria-valuemax={limits.max}
      title={t.panels.resize}
      onKeyDown={(event) => {
        const next = sizeForKey(side, size, event.key, limits);
        if (next === undefined) return;
        event.preventDefault();
        onChange(next);
      }}
      onDoubleClick={() => {
        onChange(limits.start);
      }}
      onPointerDown={(event) => {
        if (event.button !== 0) return;
        event.currentTarget.setPointerCapture(event.pointerId);
        dragRef.current = { at: position(event), size };
      }}
      onPointerMove={(event) => {
        const from = dragRef.current;
        if (!from) return;
        const distance = position(event) - from.at;
        onChange(draggedSize(side, from.size, distance, limits));
      }}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
      onLostPointerCapture={endDrag}
    />
  );
}
