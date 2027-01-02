import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Icon, type IconName } from '../app/Icon.tsx';
import { INITIAL_TEAM } from '@office/shared';
import { useI18n } from '../i18n/I18n.ts';
import { useTooltip } from '../app/Tooltip.tsx';
import type { CameraAction } from './cameraActions.ts';
import {
  PREVIEW_STATES,
  isAnimationState,
  type AnimationState,
} from './people/animation/states.ts';
import { isQuality, QUALITY_LEVELS, type Quality } from './quality.ts';

const EMPLOYEES = INITIAL_TEAM.employees.filter(({ active }) => active).length;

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
  /** Explains furniture instead, and leaves out what would hide its panel. */
  building: boolean;
}

type PopoverId = 'pan' | 'options' | 'help';

const PAN = [
  ['pan-up', 'arrow-up', 'panUp'],
  ['pan-left', 'arrow-left', 'panLeft'],
  ['pan-right', 'arrow-right', 'panRight'],
  ['pan-down', 'arrow-down', 'panDown'],
] as const;

/** Tools that show their name when there is enough room, by their icon. */
const NAMED: ReadonlySet<IconName> = new Set([
  'rotate-left',
  'rotate-right',
  'hand',
  'zoom-out',
  'zoom-in',
  'fullscreen',
  'target',
]);

interface ToolContentProps {
  icon: IconName;
  label: string;
  named?: boolean;
}

function ToolContent({
  icon,
  label,
  named = NAMED.has(icon),
}: ToolContentProps) {
  return (
    <>
      <Icon name={icon} />
      {named && <span className="tool-label">{label}</span>}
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
  building,
}: ViewportToolbarProps) {
  const { t, format } = useI18n();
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
      {/* The reason why something is unavailable is too long to show. */}
      <ToolContent
        icon={icon}
        label={label}
        {...(state['aria-disabled'] && { named: false })}
      />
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
      aria-label={t.toolbar.label}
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
      {camera('rotate-left', 'rotate-left', t.toolbar.rotateLeft)}
      {camera('rotate-right', 'rotate-right', t.toolbar.rotateRight)}
      {popover(
        'pan',
        'hand',
        t.toolbar.pan,
        PAN.map(([action, icon, id]) => (
          <button
            key={action}
            type="button"
            className="tool"
            aria-label={t.toolbar[id]}
            data-direction={action}
            onClick={() => {
              onAction(action);
            }}
          >
            <Icon name={icon} />
          </button>
        )),
      )}
      {camera('zoom-out', 'zoom-out', t.toolbar.zoomOut)}
      {camera('zoom-in', 'zoom-in', t.toolbar.zoomIn)}
      {camera('reset', 'reset', t.toolbar.reset)}
      <span className="divider" />
      {toggle('name-tag', t.toolbar.names, names)}
      {toggle('route', t.toolbar.guides, guides)}
      {popover(
        'options',
        'sliders',
        t.toolbar.options,
        <>
          <label>
            {t.toolbar.quality}
            <select
              value={quality}
              onChange={({ target }) => {
                if (isQuality(target.value)) onQualityChange(target.value);
              }}
            >
              {QUALITY_LEVELS.map((level) => (
                <option key={level} value={level}>
                  {t.quality[level]}
                </option>
              ))}
            </select>
          </label>
          <label>
            {t.toolbar.idleMovement}
            <input
              type="checkbox"
              checked={lively[0]}
              onChange={({ target }) => {
                lively[1](target.checked);
              }}
            />
          </label>
          <label>
            {t.toolbar.demo}
            <select
              value={demo}
              aria-describedby="demo-help"
              onChange={({ target }) => {
                if (isAnimationState(target.value)) onDemoChange(target.value);
              }}
            >
              {PREVIEW_STATES.map((state) => (
                <option key={state} value={state}>
                  {t.animations[state]}
                </option>
              ))}
            </select>
          </label>
          <p id="demo-help" className="secondary">
            {t.toolbar.demoHelp(format.number(EMPLOYEES))}
          </p>
        </>,
      )}
      {popover(
        'help',
        'help',
        t.toolbar.help,
        // Also describes the 3D view to screen readers while it is closed.
        <div id="view-help">
          <p>
            <strong>{building ? t.build.helpKeys : t.help.move}</strong>{' '}
            {building ? t.build.helpKeysText : t.help.moveText}
          </p>
          <p>
            <strong>{t.help.camera}</strong> {t.help.cameraText}
          </p>
          <p>
            <strong>{t.help.mouse}</strong>{' '}
            {building ? t.build.helpMouseText : t.help.mouseText}
          </p>
        </div>,
      )}
      {!building && (
        <>
          <span className="divider" />
          {fullscreen
            ? toggle('fullscreen', t.toolbar.fullscreen, fullscreen)
            : button('fullscreen', t.toolbar.noFullscreen, () => undefined, {
                'aria-disabled': true,
              })}
          {toggle('target', t.toolbar.focusMode, focusMode)}
        </>
      )}
      {tooltip}
    </div>
  );
}
