import { AnimationMixer, type AnimationAction, type Object3D } from 'three';
import { createClip, MOTIONS, strideLength } from './clips.ts';
import type { Rig } from './rig.ts';
import type { AnimationState } from './states.ts';

/** Seconds to change from one state to another. */
export const FADE = 0.22;
/** Where a walk starts: standing on one leg while the other passes it. */
const FIRST_STEP = 0.25;

/** Plays one person's movements, and changes smoothly between them. */
export class Animator {
  readonly #root: Object3D;
  readonly #rig: Rig;
  readonly #seed: number;
  readonly #mixer: AnimationMixer;
  readonly #stride: number;
  readonly #actions = new Map<AnimationState, AnimationAction>();
  readonly #weights = new Map<AnimationState, number>();
  #state: AnimationState | undefined;

  /** The seed, from 0 to 1, keeps people from moving in step. */
  constructor(root: Object3D, rig: Rig, seed: number) {
    this.#root = root;
    this.#rig = rig;
    this.#seed = seed;
    this.#mixer = new AnimationMixer(root);
    this.#stride = strideLength(rig);
  }

  get state(): AnimationState | undefined {
    return this.#state;
  }

  /** Whether a change from one state to another is under way. */
  get changing(): boolean {
    return this.#state !== undefined && this.weightOf(this.#state) < 1;
  }

  weightOf(state: AnimationState): number {
    return this.#weights.get(state) ?? 0;
  }

  /** Movements are prepared when they are first needed. */
  #actionFor(state: AnimationState): AnimationAction {
    let action = this.#actions.get(state);
    if (!action) {
      action = this.#mixer.clipAction(createClip(this.#rig, state, this.#seed));
      // Time is advanced here, not by the mixer.
      action.timeScale = 0;
      action.weight = 0;
      action.time = this.#seed * action.getClip().duration;
      action.play();
      this.#actions.set(state, action);
      this.#weights.set(state, 0);
    }
    return action;
  }

  /** The first state applies at once, and so does any after `immediately`. */
  play(state: AnimationState, immediately = false): void {
    if (state === this.#state && !immediately) return;
    const action = this.#actionFor(state);
    if (state === 'walking' && this.weightOf(state) === 0) {
      action.time = FIRST_STEP * action.getClip().duration;
    }
    if (immediately || this.#state === undefined) {
      for (const other of this.#weights.keys()) this.#weights.set(other, 0);
      this.#weights.set(state, 1);
    }
    this.#state = state;
  }

  /**
   * Shows the next moment. The walk follows the distance covered, so the feet
   * keep up with any speed. The others follow the time, if there is any.
   */
  update(seconds: number, distance: number, still = false): void {
    const current = this.#state;
    if (current === undefined) return;
    const before = this.weightOf(current);
    const after = Math.min(1, before + seconds / FADE);
    for (const [state, action] of this.#actions) {
      let weight = after;
      if (state !== current) {
        weight =
          before < 1 ? (this.weightOf(state) * (1 - after)) / (1 - before) : 0;
      }
      this.#weights.set(state, weight);
      action.enabled = weight > 0;
      action.weight = weight;
      if (weight === 0) continue;
      const { duration } = MOTIONS[state];
      if (state === 'walking') {
        action.time =
          (action.time + (distance / this.#stride) * duration) % duration;
      } else if (!still) action.time = (action.time + seconds) % duration;
    }
    this.#mixer.update(0);
  }

  dispose(): void {
    this.#mixer.stopAllAction();
    this.#mixer.uncacheRoot(this.#root);
  }
}
