import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ComponentProps,
  type KeyboardEvent,
} from 'react';
import { hrefOf } from '../app/navigation.ts';
import { usePrefersReducedMotion } from '../hooks/usePrefersReducedMotion.ts';
import type { CameraActionHandler } from './CameraControls.tsx';
import { ErrorBoundary } from './ErrorBoundary.tsx';
import {
  movementInput,
  pressKey,
  releaseKey,
  type HeldKeys,
} from './movementKeys.ts';
import {
  ANIMATION_LABELS,
  ANIMATION_STATES,
  isAnimationState,
  type AnimationState,
} from './people/animation/states.ts';
import type { MoveHandler } from './people/CeoMovement.tsx';
import { PeoplePicker } from './people/PeoplePicker.tsx';
import { actionForKey, type CameraAction } from './cameraActions.ts';
import {
  QUALITY,
  QUALITY_LEVELS,
  isQuality,
  loadQuality,
  saveQuality,
} from './quality.ts';
import { isWebGLAvailable } from './webgl.ts';

type Canvas3D = (typeof import('./OfficeCanvas.tsx'))['default'];

/**
 * Loads the 3D code separately, so the rest of the page works without it.
 * React's own Suspense would show the loading text for at least 300 ms.
 */
function OfficeCanvas(props: ComponentProps<Canvas3D>) {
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
  return Loaded ? <Loaded {...props} /> : <p>Loading 3D view…</p>;
}

const BUTTONS: readonly (readonly [CameraAction, string])[] = [
  ['rotate-left', 'Rotate left'],
  ['rotate-right', 'Rotate right'],
  ['zoom-in', 'Zoom in'],
  ['zoom-out', 'Zoom out'],
  ['reset', 'Reset view'],
];

interface OfficeViewProps {
  /** False while another page is shown. The view then waits, unseen. */
  active: boolean;
  /** Colour of the empty space around the office. */
  backdrop: string;
}

export function OfficeView({ active, backdrop }: OfficeViewProps) {
  const [available, setAvailable] = useState(() => isWebGLAvailable());
  const [showGuides, setShowGuides] = useState(false);
  const [quality, setQuality] = useState(() => loadQuality());
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const reducedMotion = usePrefersReducedMotion();
  /** The owner's own choice, or undefined to follow the system setting. */
  const [livelyChoice, setLivelyChoice] = useState<boolean>();
  const lively = livelyChoice ?? !reducedMotion;
  const [demo, setDemo] = useState<AnimationState>('idle');
  const [charactersFailed, setCharactersFailed] = useState(false);
  const [unreachable, setUnreachable] = useState(false);
  const actionRef = useRef<CameraActionHandler>(null);
  const moveRef = useRef<MoveHandler>(null);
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
    if (!active) stopMovement();
  }, [active, stopMovement]);
  const handleDestination = useCallback((reachable: boolean) => {
    setUnreachable(!reachable);
  }, []);
  const handleFailure = useCallback(() => {
    heldKeysRef.current.clear();
    setAvailable(false);
  }, []);
  const handleCharactersFailure = useCallback(() => {
    setCharactersFailed(true);
  }, []);

  if (!available) {
    return (
      <section className="office-fallback" role="alert">
        <h2>3D view unavailable</h2>
        <p>
          Your browser could not start or keep running WebGL 2. The rest of the
          page still works, and the <a href={hrefOf('team')}>Team page</a> lists
          everyone and every room.
        </p>
        <button
          type="button"
          onClick={() => {
            setAvailable(isWebGLAvailable());
          }}
        >
          Try again
        </button>
      </section>
    );
  }

  const handleKeyDown = (event: KeyboardEvent) => {
    const moves = pressKey(heldKeysRef.current, event);
    updateMovement();
    const action = actionForKey(event);
    if (!moves && !action) return;
    event.preventDefault();
    if (action) actionRef.current?.(action);
  };

  return (
    <section className="office" aria-label="3D office preview">
      <div
        className="office-canvas"
        role="application"
        aria-label="3D view"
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
            showGuides={showGuides}
            quality={quality}
            selectedId={selectedId}
            demo={demo}
            lively={lively}
            onSelect={setSelectedId}
            onDestination={handleDestination}
            onCharactersFailure={handleCharactersFailure}
            onFailure={handleFailure}
          />
        </ErrorBoundary>
        <div className="walk-notice" role="status">
          {unreachable && (
            <span>
              João can&apos;t walk there. Click a free place on the floor.
            </span>
          )}
        </div>
      </div>
      <div className="office-toolbar" role="group" aria-label="View controls">
        {BUTTONS.map(([action, label]) => (
          <button
            key={action}
            type="button"
            onClick={() => {
              actionRef.current?.(action);
            }}
          >
            {label}
          </button>
        ))}
        <button
          type="button"
          aria-pressed={showGuides}
          onClick={() => {
            setShowGuides((shown) => !shown);
          }}
        >
          Navigation guides
        </button>
        <button
          type="button"
          aria-pressed={lively}
          onClick={() => {
            setLivelyChoice(!lively);
          }}
        >
          Idle movement
        </button>
        <label>
          Graphics quality
          <select
            value={quality}
            onChange={({ target }) => {
              if (!isQuality(target.value)) return;
              setQuality(target.value);
              saveQuality(target.value);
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
          Animation demo
          <select
            value={demo}
            aria-describedby="demo-help"
            onChange={({ target }) => {
              if (isAnimationState(target.value)) setDemo(target.value);
            }}
          >
            {ANIMATION_STATES.map((state) => (
              <option key={state} value={state}>
                {ANIMATION_LABELS[state]}
              </option>
            ))}
          </select>
        </label>
      </div>
      <PeoplePicker selectedId={selectedId} onSelect={setSelectedId} />
      {charactersFailed && (
        <p role="alert">
          The characters could not be loaded. Reload the page to try again.
        </p>
      )}
      <details className="view-help">
        <summary>Controls and help</summary>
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
          <p id="demo-help">
            <strong>Animation demo:</strong> shows a movement on all seven
            employees. It is only a preview: nobody is working or talking.
          </p>
        </div>
      </details>
    </section>
  );
}
