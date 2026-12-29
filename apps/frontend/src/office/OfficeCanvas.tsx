import { Canvas, useThree } from '@react-three/fiber';
import { useEffect, useRef, type RefObject } from 'react';
import { WebGLRenderer, type WebGLRendererParameters } from 'three';
import { usePrefersReducedMotion } from '../hooks/usePrefersReducedMotion.ts';
import { CameraControls, type CameraActionHandler } from './CameraControls.tsx';
import { OfficeScene } from './OfficeScene.tsx';
import { NameTag, NameTagTracker } from './people/NameTag.tsx';
import { QUALITY, type Quality } from './quality.ts';
import { RoomLabels, RoomLabelTracker } from './RoomLabels.tsx';

interface OfficeCanvasProps {
  actionRef: RefObject<CameraActionHandler | null>;
  showGuides: boolean;
  quality: Quality;
  selectedId: string | null;
  onSelect: (personId: string | null) => void;
  onCharactersFailure: () => void;
  onFailure: () => void;
}

/** Reports a graphics context lost while the scene is in use. */
function ContextLossMonitor({
  onFailure,
}: Pick<OfficeCanvasProps, 'onFailure'>) {
  const element = useThree((state) => state.gl.domElement);
  useEffect(() => {
    element.addEventListener('webglcontextlost', onFailure);
    return () => {
      element.removeEventListener('webglcontextlost', onFailure);
    };
  }, [element, onFailure]);
  return null;
}

export default function OfficeCanvas({
  actionRef,
  showGuides,
  quality,
  selectedId,
  onSelect,
  onCharactersFailure,
  onFailure,
}: OfficeCanvasProps) {
  const settings = QUALITY[quality];
  const reducedMotion = usePrefersReducedMotion();
  const labelsRef = useRef<HTMLDivElement>(null);
  const tagRef = useRef<HTMLDivElement>(null);
  return (
    <>
      <Canvas
        orthographic
        flat
        shadows="percentage"
        frameloop="demand"
        dpr={[1, settings.maxPixelRatio]}
        camera={{ near: 0.1, far: 200 }}
        onPointerMissed={() => {
          onSelect(null);
        }}
        gl={(defaults) => {
          try {
            return new WebGLRenderer({
              ...(defaults as WebGLRendererParameters),
              antialias: true,
              powerPreference: 'high-performance',
            });
          } catch (error) {
            onFailure();
            throw error;
          }
        }}
      >
        <ContextLossMonitor onFailure={onFailure} />
        <CameraControls actionRef={actionRef} reducedMotion={reducedMotion} />
        <RoomLabelTracker labelsRef={labelsRef} />
        <NameTagTracker tagRef={tagRef} selectedId={selectedId} />
        <OfficeScene
          showGuides={showGuides}
          settings={settings}
          selectedId={selectedId}
          onSelect={onSelect}
          onFailure={onCharactersFailure}
        />
      </Canvas>
      <RoomLabels labelsRef={labelsRef} />
      <NameTag tagRef={tagRef} selectedId={selectedId} />
    </>
  );
}
