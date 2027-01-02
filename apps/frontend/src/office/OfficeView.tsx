import {
  memo,
  useCallback,
  useEffect,
  useRef,
  useState,
  type ComponentProps,
  type KeyboardEvent,
} from 'react';
import { Icon } from '../app/Icon.tsx';
import { hrefOf } from '../app/navigation.ts';
import { usePreference } from '../config/usePreference.ts';
import { eventStore } from '../events/eventStore.ts';
import { useFullscreen } from '../hooks/useFullscreen.ts';
import { usePrefersReducedMotion } from '../hooks/usePrefersReducedMotion.ts';
import { useI18n } from '../i18n/I18n.ts';
import { useControl } from '../live/liveStore.ts';
import { buildActionFor } from './buildMode/buildKeys.ts';
import type { NudgeHandler } from './buildMode/BuildScene.tsx';
import { buildStore } from './buildMode/buildStore.ts';
import type { CameraActionHandler } from './CameraControls.tsx';
import { deskOf } from './desk.ts';
import { ErrorBoundary } from './ErrorBoundary.tsx';
import {
  movementInput,
  pressKey,
  releaseKey,
  type HeldKeys,
} from './movementKeys.ts';
import type { AnimationState } from './people/animation/states.ts';
import { MeetingNotice } from './MeetingNotice.tsx';
import type { MoveHandler, SeatHandler } from './people/CeoMovement.tsx';
import { actionForKey, type CameraAction } from './cameraActions.ts';
import { ViewportToolbar } from './ViewportToolbar.tsx';
import { isWebGLAvailable } from './webgl.ts';

type Canvas3D = (typeof import('./OfficeCanvas.tsx'))['default'];

/**
 * Loads the 3D code separately, so the rest of the page works without it.
 * React's own Suspense would show the loading text for at least 300 ms.
 */
function OfficeCanvas(props: ComponentProps<Canvas3D>) {
  const { t } = useI18n();
  const { onFailure } = props;
  const [Loaded, setLoaded] = useState<Canvas3D | null>(null);
  useEffect(() => {
    let active = true;
    import('./OfficeCanvas.tsx').then(
      (module) => {
        if (active) setLoaded(() => module.default);
      },
      () => {
        if (active) onFailure();
      },
    );
    return () => {
      active = false;
    };
  }, [onFailure]);
  return Loaded ? <Loaded {...props} /> : <p>{t.view.loading}</p>;
}

interface OfficeViewProps {
  /** False while another page is shown. The view then waits, unseen. */
  active: boolean;
  /** Colour of the empty space around the office. */
  backdrop: string;
  selectedId: string | null;
  onSelect: (personId: string | null) => void;
  /** The employee whom the camera follows, who is also selected. */
  followedId: string | null;
  /** The owner wants to move the camera again. */
  onFollowEnd: () => void;
  focusMode: boolean;
  onFocusModeChange: (focusMode: boolean) => void;
  /** In Build Mode, keys and clicks belong to the furniture. */
  building: boolean;
}

/** Returns whether the key has a meaning in Build Mode. */
function buildWith(event: KeyboardEvent, nudge: NudgeHandler | null): boolean {
  const action = buildActionFor(event);
  switch (action?.kind) {
    case undefined:
      return false;
    case 'move':
      nudge?.(action.right, action.forward);
      break;
    case 'rotate':
      if (!event.repeat) buildStore.rotate();
      break;
    case 'fine':
      if (!event.repeat) buildStore.setFine(!buildStore.get().fine);
      break;
    case 'hold-or-place':
      if (event.repeat) break;
      if (buildStore.get().held) buildStore.place();
      else buildStore.lift();
  }
  return true;
}

/** Drawn again only for its own changes, not while panels are resized. */
export const OfficeView = memo(function OfficeView({
  active,
  backdrop,
  selectedId,
  onSelect,
  followedId,
  onFollowEnd,
  focusMode,
  onFocusModeChange,
  building,
}: OfficeViewProps) {
  const { t, locale } = useI18n();
  const desk = followedId ? deskOf(followedId, locale) : undefined;
  const [available, setAvailable] = useState(() => isWebGLAvailable());
  useEffect(() => {
    if (!available) eventStore.reportViewFailure();
  }, [available]);
  const [showGuides, setShowGuides] = usePreference('guides');
  const [quality, setQuality] = usePreference('quality');
  const [showNames, setShowNames] = usePreference('names');
  const reducedMotion = usePrefersReducedMotion();
  const [livelyChoice, setLivelyChoice] = usePreference('idleMovement');
  const lively = livelyChoice ?? !reducedMotion;
  const [demo, setDemo] = useState<AnimationState>('idle');
  // An emergency pause also ends the preview. Otherwise people would seem to
  // work again as soon as the office goes on.
  const paused = useControl()?.paused === true;
  if (paused && demo !== 'idle') setDemo('idle');
  const [charactersFailed, setCharactersFailed] = useState(false);
  const [unreachable, setUnreachable] = useState(false);
  const viewportRef = useRef<HTMLElement>(null);
  const canvasRef = useRef<HTMLDivElement>(null);
  const [fullscreen, setFullscreen] = useFullscreen(viewportRef);
  const actionRef = useRef<CameraActionHandler>(null);
  const moveRef = useRef<MoveHandler>(null);
  const seatRef = useRef<SeatHandler>(null);
  const nudgeRef = useRef<NudgeHandler>(null);
  const [seated, setSeated] = useState(false);
  const heldKeysRef = useRef<HeldKeys>(new Map());
  const updateMovement = useCallback(() => {
    moveRef.current?.(movementInput(heldKeysRef.current));
  }, []);
  // Keys released elsewhere are not reported, so none may stay held.
  const stopMovement = useCallback(() => {
    heldKeysRef.current.clear();
    updateMovement();
  }, [updateMovement]);
  useEffect(() => {
    window.addEventListener('blur', stopMovement);
    return () => {
      window.removeEventListener('blur', stopMovement);
    };
  }, [stopMovement]);
  useEffect(() => {
    if (active && !building) return;
    stopMovement();
    setFullscreen(false);
  }, [active, building, stopMovement, setFullscreen]);
  useEffect(() => {
    if (!active || (!focusMode && !followedId)) return;
    const leave = (event: globalThis.KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented) return;
      // One step at a time.
      if (followedId) onFollowEnd();
      else onFocusModeChange(false);
    };
    window.addEventListener('keydown', leave);
    return () => {
      window.removeEventListener('keydown', leave);
    };
  }, [active, focusMode, onFocusModeChange, followedId, onFollowEnd]);
  const handleDestination = useCallback((reachable: boolean) => {
    setUnreachable(!reachable);
  }, []);
  const handleFailure = useCallback(() => {
    heldKeysRef.current.clear();
    setAvailable(false);
    // The message must not hide the way back to the rest of the page.
    onFocusModeChange(false);
  }, [onFocusModeChange]);
  const handleCharactersFailure = useCallback(() => {
    setCharactersFailed(true);
    eventStore.reportCharactersFailure();
  }, []);

  if (!available) {
    return (
      <section className="office-fallback" role="alert">
        <h2>{t.view.unavailable}</h2>
        <p>
          {t.view.unavailableHelp}{' '}
          <a href={hrefOf('team')}>{t.view.teamLink}</a> {t.view.teamLinkHelp}
        </p>
        {desk && <p>{t.view.deskIn(desk.name, desk.room)}</p>}
        <button
          type="button"
          onClick={() => {
            setAvailable(isWebGLAvailable());
          }}
        >
          {t.view.tryAgain}
        </button>
      </section>
    );
  }

  const moveCamera = (action: CameraAction) => {
    onFollowEnd();
    actionRef.current?.(action);
  };
  const handleKeyDown = (event: KeyboardEvent) => {
    const moves = building
      ? buildWith(event, nudgeRef.current)
      : pressKey(heldKeysRef.current, event);
    updateMovement();
    const action = actionForKey(event);
    if (!moves && !action) return;
    event.preventDefault();
    if (action) moveCamera(action);
  };

  return (
    <section ref={viewportRef} className="viewport" aria-label={t.view.label}>
      <div
        ref={canvasRef}
        className="office-canvas"
        role="application"
        aria-label={t.view.canvas}
        aria-describedby="view-help"
        tabIndex={0}
        onKeyDown={handleKeyDown}
        onKeyUp={(event) => {
          releaseKey(heldKeysRef.current, event);
          updateMovement();
        }}
        onBlur={stopMovement}
      >
        <ErrorBoundary onError={handleFailure}>
          <OfficeCanvas
            active={active}
            backdrop={backdrop}
            actionRef={actionRef}
            moveRef={moveRef}
            seatRef={seatRef}
            onSeated={setSeated}
            showGuides={showGuides}
            showNames={showNames}
            quality={quality}
            selectedId={selectedId}
            demo={demo}
            lively={lively}
            onSelect={onSelect}
            followedId={followedId}
            onFollowEnd={onFollowEnd}
            onDestination={handleDestination}
            onCharactersFailure={handleCharactersFailure}
            onFailure={handleFailure}
            building={building}
            nudgeRef={nudgeRef}
          />
        </ErrorBoundary>
        <div className="walk-notice" role="status">
          {unreachable && !building && <span>{t.view.unreachable}</span>}
        </div>
      </div>
      {charactersFailed && (
        <p className="viewport-alert" role="alert">
          {t.view.charactersFailed}
        </p>
      )}
      <div className="follow-notice">
        <p role="status">
          {desk && (
            <>
              <strong>{t.view.following(desk.name)}</strong>{' '}
              {t.view.deskIn(desk.name, desk.room)}
            </>
          )}
        </p>
        {desk && (
          <button
            type="button"
            onClick={() => {
              onFollowEnd();
              // This button is gone then, and the focus must stay somewhere.
              canvasRef.current?.focus();
            }}
          >
            {t.view.stopFollowing}
          </button>
        )}
      </div>
      {!building && (
        <MeetingNotice
          seated={seated}
          onSeat={(seat) => {
            seatRef.current?.(seat);
          }}
        />
      )}
      {focusMode && (
        <button
          type="button"
          className="exit-focus-mode"
          onClick={() => {
            onFocusModeChange(false);
          }}
        >
          <Icon name="close" />
          {t.view.exitFocusMode}
        </button>
      )}
      <ViewportToolbar
        onAction={moveCamera}
        quality={quality}
        onQualityChange={setQuality}
        demo={demo}
        onDemoChange={setDemo}
        names={[showNames, setShowNames]}
        guides={[showGuides, setShowGuides]}
        lively={[lively, setLivelyChoice]}
        fullscreen={
          document.fullscreenEnabled ? [fullscreen, setFullscreen] : undefined
        }
        focusMode={[focusMode, onFocusModeChange]}
        building={building}
      />
    </section>
  );
});
