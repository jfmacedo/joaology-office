import { useFrame } from '@react-three/fiber';
import type { RefObject } from 'react';
import { Vector3 } from 'three';
import { roomName } from '../i18n/content.ts';
import { useI18n } from '../i18n/I18n.ts';
import {
  OFFICE_DEPTH,
  OFFICE_WIDTH,
  ROOMS,
} from '@office/shared/office/layout.ts';

/** Below this many pixels per metre the labels would cover the office. */
const MIN_LABEL_ZOOM = 12;
const LABEL_HEIGHT = 2.6;

const ANCHORS = ROOMS.map(
  (room) =>
    new Vector3(
      (room.label?.x ?? room.x + room.width / 2) - OFFICE_WIDTH / 2,
      LABEL_HEIGHT,
      (room.label?.z ?? room.z + room.depth / 2) - OFFICE_DEPTH / 2,
    ),
);

interface LabelsProps {
  labelsRef: RefObject<HTMLDivElement | null>;
}

/** Page elements over the canvas. Hidden from screen readers, which can use
 * the office directory instead. */
export function RoomLabels({
  labelsRef,
  covering,
}: LabelsProps & {
  /** They would cover what the CEO is placing. */
  covering: boolean;
}) {
  const { locale } = useI18n();
  return (
    <div
      ref={labelsRef}
      className="room-labels"
      data-covering={covering}
      aria-hidden="true"
    >
      {ROOMS.map((room) => (
        <span key={room.id}>
          <i style={{ background: room.accent }} />
          {roomName(room, locale)}
        </span>
      ))}
    </div>
  );
}

/** Keeps the labels over their rooms. Must come after the camera controls. */
export function RoomLabelTracker({ labelsRef }: LabelsProps) {
  useFrame(({ camera, size }) => {
    const container = labelsRef.current;
    if (!container) return;
    container.hidden = camera.zoom < MIN_LABEL_ZOOM;
    if (container.hidden) return;
    camera.updateMatrixWorld();
    ANCHORS.forEach((anchor, index) => {
      const label = container.children[index] as HTMLElement;
      const point = anchor.clone().project(camera);
      const x = ((point.x + 1) / 2) * size.width;
      const y = ((1 - point.y) / 2) * size.height;
      label.style.transform = `translate(${x}px, ${y}px) translate(-50%, -50%)`;
    });
  });
  return null;
}
