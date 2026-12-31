import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, type RefObject } from 'react';
import { usePrefersReducedMotion } from '../../hooks/usePrefersReducedMotion.ts';
import { liveStore } from '../../live/liveStore.ts';
import type { Point, Walker } from '../movement.ts';
import type { AnimationState } from './animation/states.ts';
import type { Staff } from './staff.ts';

/** On a chair the CEO is in nobody's way. The chair itself is already there. */
const NOWHERE: Point = { x: -10, z: -10 };

interface StaffMovementProps {
  staff: Staff;
  ceoRef: RefObject<Walker>;
  demo: AnimationState;
}

/**
 * Brings what the backend reports into the 3D office, without drawing
 * anything in React again. Must come after the CEO's movement and before
 * everything that shows where people are.
 */
export function StaffMovement({ staff, ceoRef, demo }: StaffMovementProps) {
  const invalidate = useThree((state) => state.invalidate);
  const reducedMotion = usePrefersReducedMotion();
  useEffect(() => {
    let shown = liveStore.getState().states;
    return liveStore.subscribe(() => {
      const { states } = liveStore.getState();
      if (states === shown) return;
      shown = states;
      invalidate();
    });
  }, [invalidate]);
  useEffect(() => {
    invalidate();
  }, [demo, reducedMotion, invalidate]);
  useEffect(
    () => () => {
      staff.dispose();
    },
    [staff],
  );
  useFrame((_state, seconds) => {
    const active = staff.update({
      seconds,
      states: liveStore.getState().states,
      demo,
      reducedMotion,
      ceo: ceoRef.current.seated ? NOWHERE : ceoRef.current,
    });
    if (active) invalidate();
  });
  return null;
}
