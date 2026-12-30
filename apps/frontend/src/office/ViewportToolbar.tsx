import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Icon, type IconName } from '../app/Icon.tsx';
import { useTooltip } from '../app/Tooltip.tsx';
import type { CameraAction } from './cameraActions.ts';
import {
  ANIMATION_LABELS,
  ANIMATION_STATES,
  isAnimationState,
  type AnimationState,
} from './people/animation/states.ts';
import { isQuality, QUALITY, QUALITY_LEVELS, type Quality } from './quality.ts';

type Toggle = readonly [on: boolean, change: (on: boolean) => void];

export interface ViewportToolbarProps {
  onAction: (action: CameraAction) => void;
  quality: Quality;
  onQualityChange: (quality: Quality) => void;
  demo: AnimationState;
  onDemoChange: (demo: AnimationState) => void;
  names: Toggle;
  guides: Toggle;
  lively: Toggle;
  /** Undefined if the browser doesn't allow it. */
  fullscreen: Toggle | undefined;
  focusMode: Toggle;
}

type PopoverId = 'pan' | 'options' | 'help';

const PAN: readonly (readonly [CameraAction, IconName, string])[] = [
  ['pan-up', 'arrow-up', 'Pan up'],
  ['pan-left', 'arrow-left', 'Pan left'],
  ['pan-right', 'arrow-right', 'Pan right'],
  ['pan-down', 'arrow-down', 'Pan down'],
];

/** Tools that show their name when there is enough room. */
const NAMED = new Set([
  'Rotate left',
  'Rotate right',
  'Pan',
  'Zoom out',
  'Zoom in',
  'Fullscreen',
  'Focus Mode',
]);

function ToolContent({ icon, label }: { icon: IconName; label: string }) {
  return (
    <>
      <Icon name={icon} />
      {NAMED.has(label) && <span className="tool-label">{label}</span>}
    </>
  );
}

/** Floats over the 3D view, but is not part of it for the keyboard. */
export function ViewportToolbar({
  onAction,
  quality,
  onQualityChange,
  demo,
  onDemoChange,
  names,
  guides,
  lively,
  fullscreen,
  focusMode,
}: ViewportToolbarProps) {
  const [open, setOpen] = useState<PopoverId | null>(null);
  const { tooltip, propsFor, hide } = useTooltip('above');
  const barRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const closeOutside = ({ target }: PointerEvent) => {
      if (!barRef.current?.contains(target as Node)) setOpen(null);
    };
    document.addEventListener('pointerdown', closeOutside);
    return () => {
      document.removeEventListener('pointerdown', closeOutside);
    };
  }, [open]);

  const button = (
    icon: IconName,
    label: string,
    onClick: () => void,
    state: { 'aria-pressed'?: boolean; 'aria-disabled'?: boolean } = {},
  ) => (
    <button
      type="button"
      className="tool"
      aria-label={label}
      {...state}
      {...propsFor(label)}
      onClick={onClick}
    >
      <ToolContent icon={icon} label={label} />
    </button>
  );
  const camera = (action: CameraAction, icon: IconName, label: string) =>
    button(icon, label, () => {
      onAction(action);
    });
  const toggle = (icon: IconName, label: string, [on, change]: Toggle) =>
    button(
      icon,
      label,
      () => {
        change(!on);
      },
      { 'aria-pressed': on },
    );
  const popover = (
    id: PopoverId,
    icon: IconName,
    label: string,
    children: ReactNode,
  ) => (
    <div className="popover-anchor">
      <button
        type="button"
        className="tool"
        data-popover={id}
        aria-label={label}
        aria-expanded={open === id}
        aria-controls={`popover-${id}`}
        {...propsFor(label)}
        onClick={() => {
          hide();
          setOpen(open === id ? null : id);
        }}
      >
        <ToolContent icon={icon} label={label} />
      </button>
      <div
        id={`popover-${id}`}
        className="popover"
        data-kind={id}
        role="group"
        aria-label={label}
        hidden={open !== id}
      >
        {children}
      </div>
    </div>
  );

  return (
    <div
      ref={barRef}
      className="viewport-toolbar"
      role="group"
      aria-label="View controls"
      onKeyDown={(event) => {
        if (event.key !== 'Escape') return;
        hide();
        if (!open) return;
        // Only closes this, and doesn't also leave Focus Mode.
        event.preventDefault();
        barRef.current
          ?.querySelector<HTMLElement>(`[data-popover='${open}']`)
          ?.focus();
        hide();
        setOpen(null);
      }}
    >
      {camera('rotate-left', 'rotate-left', 'Rotate left')}
      {camera('rotate-right', 'rotate-right', 'Rotate right')}
      {popover(
        'pan',
        'hand',
        'Pan',
        PAN.map(([action, icon, label]) => (
          <button
            key={action}
            type="button"
            className="tool"
            aria-label={label}
            data-direction={action}
            onClick={() => {
              onAction(action);
            }}
          >
            <Icon name={icon} />
          </button>
        )),
      )}
      {camera('zoom-out', 'zoom-out', 'Zoom out')}
      {camera('zoom-in', 'zoom-in', 'Zoom in')}
      {camera('reset', 'reset', 'Reset view')}
      <span className="divider" />
      {toggle('name-tag', 'Employee names', names)}
      {toggle('route', 'Navigation guides', guides)}
      {popover(
        'options',
        'sliders',
        'View options',
        <>
          <label>
            Graphics quality
            <select
              value={quality}
              onChange={({ target }) => {
                if (isQuality(target.value)) onQualityChange(target.value);
              }}
            >
              {QUALITY_LEVELS.map((level) => (
                <option key={level} value={level}>
                  {QUALITY[level].label}
                </option>
              ))}
            </select>
          </label>
          <label>
            Idle movement
            <input
              type="checkbox"
              checked={lively[0]}
              onChange={({ target }) => {
                lively[1](target.checked);
              }}
            />
          </label>
          <label>
            Animation demo
            <select
              value={demo}
              aria-describedby="demo-help"
              onChange={({ target }) => {
                if (isAnimationState(target.value)) onDemoChange(target.value);
              }}
            >
              {ANIMATION_STATES.map((state) => (
                <option key={state} value={state}>
                  {ANIMATION_LABELS[state]}
                </option>
              ))}
            </select>
          </label>
          <p id="demo-help" className="secondary">
            The demo shows a movement on all seven employees. It is only a
            preview: nobody is working or talking.
          </p>
        </>,
      )}
      {popover(
        'help',
        'help',
        'Controls and help',
        // Also describes the 3D view to screen readers while it is closed.
        <div id="view-help">
          <p>
            <strong>Move João:</strong> click a free place on the floor. By
            keyboard, click the 3D view or reach it with Tab, then hold W, A, S,
            D or the arrow keys. Up is always away from you, whichever way the
            view is turned. João walks around walls, furniture and people.
          </p>
          <p>
            <strong>Camera, by keyboard:</strong> Shift + arrows to move, Q and
            E to rotate, plus and minus to zoom, and Home to reset.
          </p>
          <p>
            <strong>Mouse:</strong> drag to move the camera, right-drag to
            rotate, scroll to zoom, and click a person to select them.
          </p>
        </div>,
      )}
      <span className="divider" />
      {fullscreen
        ? toggle('fullscreen', 'Fullscreen', fullscreen)
        : button(
            'fullscreen',
            'Fullscreen (not available in this browser)',
            () => undefined,
            { 'aria-disabled': true },
          )}
      {toggle('target', 'Focus Mode', focusMode)}
      {tooltip}
    </div>
  );
}
