import { enGB } from '../../../i18n/en-GB.ts';
import { INITIAL_TEAM } from '@office/shared';
import { Object3D, Quaternion, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { WALK_SPEED } from '../../movement.ts';
import { AVATARS, currentPlace, officeAvatars } from '../avatars.ts';
import sharedFile from '../characters.glb?inline';
import { readCharacters, type CharacterModel } from '../models.ts';
import { Animator, FADE } from './animator.ts';
import { ballOf, CONTACT, createClip, MOTIONS, strideLength } from './clips.ts';
import {
  ANIMATION_STATES,
  currentState,
  isAnimationState,
  isSeated,
  type AnimationState,
} from './states.ts';

const OWN_FILES = Object.values(
  import.meta.glob<string>('../characters/*.glb', {
    eager: true,
    query: '?inline',
    import: 'default',
  }),
);
const NAMES = AVATARS.map(({ model }) => model);
const KEYBOARD_TOP = 0.78;

async function read(url: string): Promise<Map<string, CharacterModel>> {
  const data = await (await fetch(url)).arrayBuffer();
  return readCharacters((await new GLTFLoader().parseAsync(data, '')).scene);
}

let own: Map<string, CharacterModel>;
let shared: Map<string, CharacterModel>;
beforeAll(async () => {
  // Pictures are not needed here, and Node.js can't read them.
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  const files = await Promise.all(OWN_FILES.map(read));
  own = new Map(files.flatMap((models) => [...models]));
  shared = await read(sharedFile);
  vi.restoreAllMocks();
});

/** Everyone's own model, and the earlier ones used if those can't be loaded. */
const EVERYONE = (['own', 'shared'] as const).flatMap((kind) =>
  NAMES.map((name) => [kind, name] as const),
);
function modelOf(kind: 'own' | 'shared', name: string): CharacterModel {
  return (kind === 'own' ? own : shared).get(name)!;
}

function withAnimator(
  model: CharacterModel,
  check: (animator: Animator) => void,
  seed = 0.3,
): void {
  const animator = new Animator(model.root, model.rig, seed);
  try {
    check(animator);
  } finally {
    animator.dispose();
    model.root.position.set(0, 0, 0);
  }
}

function jointOf({ root }: CharacterModel, name: string): Object3D {
  const found = root.getObjectByName(`${root.name}-${name}`);
  if (!found) throw new Error(`${root.name} has no joint ${name}`);
  return found;
}
const positionOf = (model: CharacterModel, name: string) =>
  jointOf(model, name).getWorldPosition(new Vector3());

const sumOfWeights = (animator: Animator) =>
  ANIMATION_STATES.reduce((sum, state) => sum + animator.weightOf(state), 0);

describe('animation states', () => {
  it('maps movement to walking, whatever else is shown', () => {
    expect(currentState(false)).toBe('idle');
    for (const state of ANIMATION_STATES) {
      expect(currentState(true, state)).toBe('walking');
      expect(currentState(false, state)).toBe(state);
    }
  });

  it('recognises its own states only', () => {
    expect(ANIMATION_STATES.every(isAnimationState)).toBe(true);
    for (const other of ['', 'Idle', 'working', null, undefined, 1]) {
      expect(isAnimationState(other)).toBe(false);
    }
  });

  it('has a movement and a different label for every state', () => {
    expect(Object.keys(MOTIONS).toSorted()).toEqual(
      [...ANIMATION_STATES].toSorted(),
    );
    expect(new Set(Object.values(enGB.animations)).size).toBe(
      ANIMATION_STATES.length,
    );
  });
});

describe('places in the animation demo', () => {
  const ceoPlace = { x: 1, z: 2, heading: 30 };

  it('never moves the CEO', () => {
    const ceo = AVATARS.find(({ controlledByOwner }) => controlledByOwner)!;
    for (const state of ANIMATION_STATES) {
      expect(currentPlace(ceo, ceoPlace, state)).toBe(ceoPlace);
    }
  });

  it('puts employees on their chairs only for seated states', () => {
    const employees = officeAvatars(INITIAL_TEAM).filter(
      ({ controlledByOwner }) => !controlledByOwner,
    );
    expect(employees).toHaveLength(7);
    for (const avatar of employees) {
      for (const state of ANIMATION_STATES) {
        expect(currentPlace(avatar, ceoPlace, state)).toBe(
          isSeated(state) ? avatar.seat[state] : avatar.place,
        );
      }
      const { sitting, typing } = avatar.seat;
      expect(typing.heading).toBe(sitting.heading);
      expect(
        Math.hypot(typing.x - sitting.x, typing.z - sitting.z),
      ).toBeLessThanOrEqual(0.181);
    }
  });
});

describe.each(EVERYONE)('movements (%s model of %s)', (kind, name) => {
  it('only uses joints that exist, and loops without a jump', () => {
    const { rig, root } = modelOf(kind, name);
    for (const state of ANIMATION_STATES) {
      const clip = createClip(rig, state, 0.3);
      expect(clip.duration).toBe(MOTIONS[state].duration);
      for (const track of clip.tracks) {
        const [node] = track.name.split('.');
        expect(root.getObjectByName(node!), track.name).toBeDefined();
        expect(track.values.every(Number.isFinite), track.name).toBe(true);
        const size = track.getValueSize();
        expect([...track.values.slice(-size)]).toEqual([
          ...track.values.slice(0, size),
        ]);
        if (size !== 4) continue;
        // No joint snaps round between two neighbouring poses.
        const a = new Quaternion();
        const b = new Quaternion();
        for (let i = 4; i < track.values.length; i += 4) {
          a.fromArray(track.values, i - 4);
          b.fromArray(track.values, i);
          expect(a.angleTo(b), `${state} ${track.name}`).toBeLessThan(0.45);
        }
      }
    }
  });

  it('keeps the planted foot in place at walking speed', () => {
    const model = modelOf(kind, name);
    const { root, rig } = model;
    withAnimator(model, (animator) => {
      const stride = strideLength(rig);
      const step = WALK_SPEED / 60;
      animator.play('walking', true);
      // Heel first, then the ball of the foot: two points under the sole.
      const soles = (['L', 'R'] as const).map((side) => {
        const ankle = rig.joints.get(`foot${side}`)!;
        return {
          foot: jointOf(model, `foot${side}`),
          heel: new Vector3(0, -ankle.y, -0.045),
          ball: new Vector3(0, -ankle.y, ballOf(rig, side) - ankle.z),
          offset: side === 'L' ? 0 : 0.5,
          last: undefined as { on: string; at: Vector3 } | undefined,
        };
      });
      let worst = 0;
      let planted = 0;
      let phase = 0.25;
      for (let frame = 0; frame < 120; frame++) {
        animator.update(1 / 60, step);
        phase = (phase + step / stride) % 1;
        root.position.z += step;
        root.updateMatrixWorld(true);
        for (const sole of soles) {
          const part = ((phase + sole.offset) % 1) / CONTACT;
          const on = part < 0.2 ? 'heel' : part < 0.95 ? 'ball' : '';
          if (on === '') {
            sole.last = undefined;
            continue;
          }
          const at = sole.foot.localToWorld(sole[on].clone());
          if (sole.last?.on === on) {
            planted++;
            worst = Math.max(worst, Math.abs(at.z - sole.last.at.z));
          }
          sole.last = { on, at };
        }
      }
      expect(planted).toBeGreaterThan(60);
      // The body moves 5 cm in the same time.
      expect(worst).toBeLessThan(0.003);
    });
  });

  it('keeps feet on the floor and hands on the keyboard', () => {
    const model = modelOf(kind, name);
    withAnimator(model, (animator) => {
      for (const state of ANIMATION_STATES) {
        animator.play(state, true);
        for (let i = 0; i < 40; i++) {
          animator.update(MOTIONS[state].duration / 40, 0.05);
          model.root.updateMatrixWorld(true);
          for (const side of ['L', 'R']) {
            const rest = model.rig.joints.get(`foot${side}`)!.y;
            const { y } = positionOf(model, `foot${side}`);
            expect(y - rest, `${state} foot`).toBeGreaterThan(-0.012);
            if (state === 'idle' || state === 'talking') {
              expect(y - rest, `${state} foot`).toBeLessThan(0.01);
            }
            if (state !== 'typing') continue;
            const hand = positionOf(model, `hand${side}`);
            expect(hand.y).toBeGreaterThan(KEYBOARD_TOP + 0.02);
            expect(hand.y).toBeLessThan(KEYBOARD_TOP + 0.09);
            expect(hand.z).toBeGreaterThan(0.45);
            expect(hand.z).toBeLessThan(0.56);
          }
        }
      }
    });
  });

  it('stays close to the approved stance while idle', () => {
    const model = modelOf(kind, name);
    withAnimator(model, (animator) => {
      animator.play('idle', true);
      let headTurn = 0;
      for (let i = 0; i < 56; i++) {
        animator.update(0.25, 0);
        for (const [joint, stance] of model.rig.stance) {
          const angle = jointOf(model, joint).quaternion.angleTo(stance);
          if (joint === 'head') headTurn = Math.max(headTurn, angle);
          expect(angle, joint).toBeLessThan(0.3);
        }
      }
      expect(headTurn).toBeGreaterThan(0.05);
    });
  });
});

describe('Animator', () => {
  const someone = () => own.get(NAMES[0]!)!;

  it('shows the first state at once and fades to the next', () => {
    withAnimator(someone(), (animator) => {
      expect(animator.state).toBeUndefined();
      animator.play('idle');
      animator.update(0, 0);
      expect(animator.weightOf('idle')).toBe(1);
      expect(animator.changing).toBe(false);

      animator.play('walking');
      expect(animator.changing).toBe(true);
      let before = 0;
      for (let time = 0; time < FADE - 0.02; time += 0.02) {
        animator.update(0.02, 0.06);
        expect(animator.weightOf('walking')).toBeGreaterThan(before);
        expect(sumOfWeights(animator)).toBeCloseTo(1, 6);
        before = animator.weightOf('walking');
      }
      animator.update(0.05, 0.06);
      expect(animator.weightOf('walking')).toBe(1);
      expect(animator.changing).toBe(false);
    });
  });

  it('stays balanced when the state changes during a fade', () => {
    withAnimator(someone(), (animator) => {
      const order: AnimationState[] = [
        'idle',
        'walking',
        'typing',
        'walking',
        'idle',
        'talking',
      ];
      for (const state of order) {
        animator.play(state);
        for (let i = 0; i < 3; i++) {
          animator.update(0.03, 0.05);
          expect(sumOfWeights(animator)).toBeCloseTo(1, 6);
        }
      }
      animator.update(FADE, 0);
      expect(animator.weightOf('talking')).toBe(1);
      expect(sumOfWeights(animator)).toBe(1);
    });
  });

  it('can change at once', () => {
    withAnimator(someone(), (animator) => {
      animator.play('walking');
      animator.play('sitting', true);
      expect(animator.weightOf('sitting')).toBe(1);
      expect(animator.weightOf('walking')).toBe(0);
    });
  });

  it('never turns a joint abruptly when starting or stopping', () => {
    const model = someone();
    withAnimator(model, (animator) => {
      const joints = [...model.rig.joints.keys()].map((joint) =>
        jointOf(model, joint),
      );
      const before = joints.map(() => new Quaternion());
      const run = (state: AnimationState, frames: number, check: boolean) => {
        animator.play(state);
        for (let i = 0; i < frames; i++) {
          joints.forEach((joint, n) => before[n]!.copy(joint.quaternion));
          animator.update(1 / 60, state === 'walking' ? WALK_SPEED / 60 : 0);
          if (!check) continue;
          joints.forEach((joint, n) => {
            const turn = joint.quaternion.angleTo(before[n]!);
            expect(turn, `${state} ${joint.name}`).toBeLessThan(0.3);
          });
        }
      };
      run('idle', 1, false);
      run('walking', 50, true);
      run('idle', 30, true);
    });
  });

  it('walks by distance and not by time', () => {
    const model = someone();
    const pose = () => jointOf(model, 'upperLegL').quaternion.clone();
    withAnimator(model, (animator) => {
      animator.play('walking', true);
      animator.update(0, 0);
      const start = pose();
      animator.update(5, 0);
      expect(pose().angleTo(start)).toBeLessThan(1e-6);
      const stride = strideLength(model.rig);
      animator.update(0.01, stride / 2);
      expect(pose().angleTo(start)).toBeGreaterThan(0.2);
      animator.update(0.01, stride / 2);
      expect(pose().angleTo(start)).toBeLessThan(1e-3);
    });
  });

  it('holds still when asked to, but still changes state', () => {
    const model = someone();
    const pose = () => jointOf(model, 'chest').quaternion.clone();
    withAnimator(model, (animator) => {
      animator.play('idle');
      animator.update(0, 0, true);
      const start = pose();
      animator.update(1, 0, true);
      expect(pose().angleTo(start)).toBeLessThan(1e-6);
      animator.update(1, 0);
      expect(pose().angleTo(start)).toBeGreaterThan(1e-4);
      animator.play('talking');
      animator.update(FADE, 0, true);
      expect(animator.weightOf('talking')).toBe(1);
    });
  });

  it('gives the joints back as they were', () => {
    const model = someone();
    withAnimator(model, (animator) => {
      animator.play('typing');
      animator.update(1, 0);
    });
    for (const [joint, stance] of model.rig.stance) {
      expect(jointOf(model, joint).quaternion.angleTo(stance)).toBeLessThan(
        1e-3,
      );
    }
  });
});
