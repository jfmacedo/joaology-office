// Kept free of Three.js, so the page can list the states without the 3D code.

/** What a body can do. It says nothing about any work being done. */
export const ANIMATION_STATES = [
  'idle',
  'walking',
  'sitting',
  'typing',
  'talking',
  /** Talking on a chair, in a meeting. */
  'speaking',
] as const;
export type AnimationState = (typeof ANIMATION_STATES)[number];

export function isAnimationState(value: unknown): value is AnimationState {
  return ANIMATION_STATES.some((state) => state === value);
}

/** What the preview offers. Speaking belongs to real meetings only. */
export const PREVIEW_STATES = ANIMATION_STATES.filter(
  (state) => state !== 'speaking',
);

/** Whether the state only makes sense on a chair. */
export function isSeated(
  state: AnimationState,
): state is 'sitting' | 'typing' | 'speaking' {
  return state === 'sitting' || state === 'typing' || state === 'speaking';
}

/** Whoever moves is walking, whatever else they were doing. */
export function currentState(
  moving: boolean,
  otherwise: AnimationState = 'idle',
): AnimationState {
  return moving ? 'walking' : otherwise;
}

/** Metres from the seat to the keyboard that suit the typing movement. */
export const TYPING_REACH = 0.64;
