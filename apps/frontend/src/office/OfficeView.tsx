import {
  Suspense,
  lazy,
  useCallback,
  useRef,
  useState,
  type KeyboardEvent,
} from 'react';
import type { CameraActionHandler } from './CameraControls.tsx';
import { ErrorBoundary } from './ErrorBoundary.tsx';
import { actionForKey, type CameraAction } from './cameraActions.ts';
import { isWebGLAvailable } from './webgl.ts';

// Loaded separately so the rest of the page works without the 3D code.
const OfficeCanvas = lazy(() => import('./OfficeCanvas.tsx'));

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
  const actionRef = useRef<CameraActionHandler>(null);
  const handleFailure = useCallback(() => {
    setAvailable(false);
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
          <Suspense fallback={<p>Loading 3D view…</p>}>
            <OfficeCanvas
              actionRef={actionRef}
              showGuides={showGuides}
              onFailure={handleFailure}
            />
          </Suspense>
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
      </div>
      <p id="camera-help">
        Mouse: drag to move, right-drag to rotate, scroll to zoom. Keyboard:
        select the view, then use Shift + arrows to move, Q and E to rotate,
        plus and minus to zoom, and Home to reset.
      </p>
    </section>
  );
}
