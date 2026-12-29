import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ComponentProps,
  type KeyboardEvent,
} from 'react';
import type { CameraActionHandler } from './CameraControls.tsx';
import { ErrorBoundary } from './ErrorBoundary.tsx';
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

export function OfficeView() {
  const [available, setAvailable] = useState(() => isWebGLAvailable());
  const [showGuides, setShowGuides] = useState(false);
  const [quality, setQuality] = useState(() => loadQuality());
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [charactersFailed, setCharactersFailed] = useState(false);
  const actionRef = useRef<CameraActionHandler>(null);
  const handleFailure = useCallback(() => {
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
          page still works.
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
    const action = actionForKey(event);
    if (!action) return;
    event.preventDefault();
    actionRef.current?.(action);
  };

  return (
    <section className="office" aria-label="3D office preview">
      <div
        className="office-canvas"
        role="application"
        aria-label="3D view"
        aria-describedby="camera-help"
        tabIndex={0}
        onKeyDown={handleKeyDown}
      >
        <ErrorBoundary onError={handleFailure}>
          <OfficeCanvas
            actionRef={actionRef}
            showGuides={showGuides}
            quality={quality}
            selectedId={selectedId}
            onSelect={setSelectedId}
            onCharactersFailure={handleCharactersFailure}
            onFailure={handleFailure}
          />
        </ErrorBoundary>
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
      </div>
      <PeoplePicker selectedId={selectedId} onSelect={setSelectedId} />
      {charactersFailed && (
        <p role="alert">
          The characters could not be loaded. Reload the page to try again.
        </p>
      )}
      <p id="camera-help">
        Mouse: drag to move, right-drag to rotate, scroll to zoom, click a
        person to select them. Keyboard: select the view, then use Shift +
        arrows to move, Q and E to rotate, plus and minus to zoom, and Home to
        reset.
      </p>
    </section>
  );
}
