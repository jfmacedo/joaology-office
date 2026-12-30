import { useFrame } from '@react-three/fiber';
import type { RefObject } from 'react';
import { Vector3 } from 'three';
import { OFFICE_DEPTH, OFFICE_WIDTH } from '../layout.ts';
import type { StandingPlace } from '../workstations.ts';
import { isSeated, type AnimationState } from './animation/states.ts';
import { AVATARS, currentPlace } from './avatars.ts';

/** Just above the tallest character. */
const TAG_HEIGHT = 2;
const SEATED_TAG_HEIGHT = 1.65;

interface NameTagProps {
  tagRef: RefObject<HTMLDivElement | null>;
  selectedId: string | null;
}

/** The selected person's name, over the canvas. Screen readers get the same
 * information from the list of people. */
export function NameTag({ tagRef, selectedId }: NameTagProps) {
  const selected = AVATARS.find(({ personId }) => personId === selectedId);
  return (
    <div ref={tagRef} className="name-tag" aria-hidden="true">
      {selected && (
        <span style={{ borderColor: selected.accent }}>
          <strong>{selected.displayName}</strong> {selected.role}
        </span>
      )}
    </div>
  );
}

const point = new Vector3();

interface NameTagTrackerProps extends NameTagProps {
  ceoRef: RefObject<StandingPlace>;
  demo: AnimationState;
}

/**
 * Keeps the name over the character. Must come after the camera controls and
 * the CEO's movement.
 */
export function NameTagTracker({
  tagRef,
  selectedId,
  ceoRef,
  demo,
}: NameTagTrackerProps) {
  useFrame(({ camera, size }) => {
    const tag = tagRef.current?.firstElementChild as HTMLElement | null;
    const selected = AVATARS.find(({ personId }) => personId === selectedId);
    if (!tag || !selected) return;
    const { x, z } = currentPlace(selected, ceoRef.current, demo);
    const seated = isSeated(demo) && !selected.controlledByOwner;
    const height = seated ? SEATED_TAG_HEIGHT : TAG_HEIGHT;
    camera.updateMatrixWorld();
    point.set(x - OFFICE_WIDTH / 2, height, z - OFFICE_DEPTH / 2);
    point.project(camera);
    const left = ((point.x + 1) / 2) * size.width;
    const top = ((1 - point.y) / 2) * size.height;
    tag.style.setProperty(
      'transform',
      `translate(${left}px, ${top}px) translate(-50%, -100%)`,
    );
  });
  return null;
}
