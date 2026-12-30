import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useRef, type RefObject } from 'react';
import { Vector3 } from 'three';
import { isActive, walk, type Walker } from '../movement.ts';
import { NO_MOVEMENT, type MovementInput } from '../movementKeys.ts';

export type MoveHandler = (input: MovementInput) => void;

interface CeoMovementProps {
  moveRef: RefObject<MoveHandler | null>;
  ceoRef: RefObject<Walker>;
}

const view = new Vector3();

/**
 * Moves the CEO while keys are held. Must come after the camera controls and
 * before everything that shows where the CEO is.
 */
export function CeoMovement({ moveRef, ceoRef }: CeoMovementProps) {
  const invalidate = useThree((state) => state.invalidate);
  const inputRef = useRef(NO_MOVEMENT);
  const activeRef = useRef(false);

  useEffect(() => {
    moveRef.current = (input) => {
      inputRef.current = input;
      invalidate();
    };
    return () => {
      moveRef.current = null;
    };
  }, [moveRef, invalidate]);

  useFrame(({ camera }, delta) => {
    const input = inputRef.current;
    if (!isActive(ceoRef.current, input)) {
      activeRef.current = false;
      return;
    }
    // Nothing is drawn while the office is still, so the first frame's time
    // includes the whole pause before it.
    const elapsed = activeRef.current ? delta : 0;
    activeRef.current = true;
    camera.getWorldDirection(view);
    ceoRef.current = walk(ceoRef.current, input, view, elapsed);
    invalidate();
  });

  return null;
}
