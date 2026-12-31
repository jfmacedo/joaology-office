import {
  AnimationClip,
  MathUtils,
  QuaternionKeyframeTrack,
  Vector3,
  VectorKeyframeTrack,
} from 'three';
import {
  armLengths,
  joint,
  legLength,
  solvePose,
  type ArmPose,
  type BodyPose,
  type FootPose,
  type Rig,
  type Triple,
} from './rig.ts';
import { TYPING_REACH, type AnimationState } from './states.ts';

// All movements are written for this project. They are made from each person's
// own measurements, so feet and hands end up in the right place for everyone.

/** A looping movement. The phase runs from 0 to 1, and 1 looks like 0. */
interface Motion {
  /** Seconds one loop takes. */
  duration: number;
  /** Poses calculated per loop. In between, joints turn evenly. */
  samples: number;
  pose: (rig: Rig, phase: number, seed: number) => BodyPose;
}

const { lerp, smoothstep } = MathUtils;
const wave = (phase: number, times: number, shift = 0) =>
  Math.sin(2 * Math.PI * (phase * times + shift));

/** Rises from 0 to 1 and falls again, once per loop. */
function pulse(phase: number, from: number, to: number, ease: number): number {
  return (
    smoothstep(phase, from, from + ease) *
    (1 - smoothstep(phase, to - ease, to))
  );
}

/** Looks somewhere now and then. Angles are degrees: down, to the left. */
type Glance = readonly [from: number, to: number, down: number, left: number];
function look(phase: number, glances: readonly Glance[], ease: number) {
  let down = 0;
  let left = 0;
  for (const [from, to, downwards, sideways] of glances) {
    const amount = pulse(phase, from, to, ease);
    down += amount * downwards;
    left += amount * sideways;
  }
  return { down, left };
}

/** Where the feet are in the approved stance. */
function standingFeet(rig: Rig): Record<'L' | 'R', FootPose> {
  const foot = (side: 'L' | 'R'): FootPose => {
    const at = (name: string) => joint(rig, name + side);
    const thigh = rig.stance.get(`upperLeg${side}`)!;
    const shin = thigh.clone().multiply(rig.stance.get(`lowerLeg${side}`)!);
    const ankle = at('upperLeg')
      .clone()
      .add(at('lowerLeg').clone().sub(at('upperLeg')).applyQuaternion(thigh))
      .add(at('foot').clone().sub(at('lowerLeg')).applyQuaternion(shin));
    // Both feet on the floor, however the legs are spread.
    return { ankle: [ankle.x, at('foot').y, ankle.z], pitch: 0 };
  };
  return { L: foot('L'), R: foot('R') };
}

const standingHips = (rig: Rig, side = 0, lower = 0.004): Triple => {
  const { x, y, z } = joint(rig, 'hips');
  return [x + side, y - lower, z];
};

const idle: Motion = {
  duration: 14,
  samples: 112,
  pose: (rig, phase, seed) => {
    const breath = wave(phase, 4);
    const sway = wave(phase, 1, seed);
    const way = seed < 0.5 ? 1 : -1;
    const { down, left } = look(
      phase,
      [
        [0.16, 0.36, 1, 13 * way],
        [0.55, 0.68, 5, -5 * way],
        [0.72, 0.92, -1, -15 * way],
      ],
      0.05,
    );
    return {
      hips: standingHips(rig, 0.011 * sway),
      hipsTurn: [0, 0.8 * sway, 0.7 * sway],
      spine: [-0.3 * breath, left * 0.06, -0.8 * sway],
      chest: [-0.7 * breath, left * 0.08, -0.3 * sway],
      breath: 0.0035 * breath,
      head: [down + breath * 0.8, left * 0.86, 1.2 * wave(phase, 1, 0.3)],
      feet: standingFeet(rig),
      keepStance: true,
    };
  },
};

/**
 * The share of a step cycle for which each foot is on the floor. Slightly less
 * than half, as in any brisk pace; otherwise the legs could not reach.
 */
export const CONTACT = 0.44;
/** Metres per loop, for a leg of one metre. */
const STRIDE = 2.3;

/** Metres covered by one loop of the walk: a step with each foot. */
export const strideLength = (rig: Rig) => STRIDE * legLength(rig);

/** Metres the middle of a step lies in front of the hips. */
const LANDING = -0.03;

/** The ball of the foot. The earlier models have no joint there. */
export const ballOf = (rig: Rig, side: 'L' | 'R') =>
  rig.joints.get(`toes${side}`)?.z ?? joint(rig, `foot${side}`).z + 0.11;

/**
 * One foot of a walk. While it is on the floor it moves backwards exactly as
 * fast as the body moves forwards, so it does not slide.
 */
function walkingFoot(rig: Rig, side: 'L' | 'R', phase: number): FootPose {
  const stride = strideLength(rig);
  const ankle = joint(rig, `foot${side}`);
  const ball = ballOf(rig, side);
  const front = (stride * CONTACT) / 2 + LANDING;
  const back = front - stride * CONTACT;
  const own = phase - Math.floor(phase);
  let along: number;
  let lift = 0;
  let pitch: number;
  if (own < CONTACT) {
    const part = own / CONTACT;
    along = front - stride * own;
    pitch =
      14 * (1 - smoothstep(part, 0, 0.22)) - 38 * smoothstep(part, 0.5, 1.08);
  } else {
    const part = (own - CONTACT) / (1 - CONTACT);
    // Leaves the floor at its speed, and is slowing down when it lands.
    const slope = -stride * (1 - CONTACT);
    const landing = slope * 0.35;
    const p2 = part * part;
    const p3 = p2 * part;
    along =
      (2 * p3 - 3 * p2 + 1) * back +
      (p3 - 2 * p2 + part) * slope +
      (3 * p2 - 2 * p3) * front +
      (p3 - p2) * landing;
    lift = 0.075 * Math.sin(Math.PI * part) ** 1.5;
    const left = -38 * smoothstep(1, 0.5, 1.08);
    pitch =
      lerp(left, 14, smoothstep(part, 0.05, 0.85)) -
      12 * pulse(part, 0, 0.5, 0.25);
  }
  // Rolls over the heel first and over the ball of the foot afterwards.
  const pivot = new Vector3(0, 0, pitch > 0 ? ankle.z - 0.045 : ball);
  const turned = new Vector3(0, ankle.y, ankle.z)
    .sub(pivot)
    .applyAxisAngle(new Vector3(1, 0, 0), MathUtils.degToRad(-pitch))
    .add(pivot);
  return {
    ankle: [ankle.x * 0.72, turned.y + lift, turned.z + along],
    pitch,
    out: 4,
  };
}

function swingingArm(rig: Rig, swing: number): ArmPose {
  const [upper, lower] = armLengths(rig);
  // Forwards the elbow bends more than backwards.
  const shoulder = MathUtils.degToRad(26 * swing - 4);
  const elbow = shoulder + MathUtils.degToRad(38 + 16 * swing);
  const out = 0.17;
  return {
    wrist: [
      (upper + lower * 0.7) * out,
      -(upper * Math.cos(shoulder) + lower * Math.cos(elbow)) *
        Math.sqrt(1 - out ** 2),
      upper * Math.sin(shoulder) + lower * Math.sin(elbow),
    ],
    elbow: [0.35, 0, -1],
    curl: 28,
  };
}

const walking: Motion = {
  // Played by distance. The duration only counts for walking on the spot.
  duration: 0.62,
  samples: 48,
  pose: (rig, phase) => {
    // The left foot lands at phase 0 and the right one half a loop later.
    const step = Math.cos(2 * Math.PI * phase);
    const { x, y, z } = joint(rig, 'hips');
    const lift = -Math.cos(4 * Math.PI * (phase - 0.02));
    const side = wave(phase, 1);
    return {
      hips: [x + 0.012 * side, y - 0.046 + 0.027 * lift, z + 0.01],
      hipsTurn: [4, -7 * step, -2.2 * side],
      spine: [2, 5 * step, 1.4 * side],
      chest: [1, 7 * step, 0.8 * side],
      // The head stays level and looks ahead.
      head: [-5 + 0.8 * lift, -5 * step, 0],
      feet: {
        L: walkingFoot(rig, 'L', phase),
        R: walkingFoot(rig, 'R', phase + 0.5),
      },
      arms: { L: swingingArm(rig, -step), R: swingingArm(rig, step) },
    };
  },
};

/** Height of the seats in the office, and of the hips above them. */
const SEAT_HEIGHT = 0.51;
const HIPS_ABOVE_SEAT = 0.085;

/** Sitting upright with the feet on the floor, or on the toes if too short. */
function seated(rig: Rig, forward: number, apart: number) {
  const hip = joint(rig, 'upperLegL');
  const hips = joint(rig, 'hips');
  const height = SEAT_HEIGHT + HIPS_ABOVE_SEAT;
  const shin = joint(rig, 'footL').distanceTo(joint(rig, 'lowerLegL'));
  const thigh = joint(rig, 'lowerLegL').distanceTo(hip);
  const ankleRest = joint(rig, 'footL').y;
  const ankleY = Math.max(ankleRest, height - 0.09 - shin);
  const raised = ankleY - ankleRest;
  const pitch = -MathUtils.radToDeg(Math.asin(Math.min(raised / 0.1, 0.5)));
  const foot = (sign: 1 | -1): FootPose => ({
    ankle: [sign * (hip.x + apart), ankleY, forward + thigh * 0.97],
    pitch,
    out: 6,
  });
  return {
    hips: [0, height + hips.y - hip.y, forward] as Triple,
    feet: { L: foot(1), R: foot(-1) },
  };
}

const sitting: Motion = {
  duration: 12,
  samples: 96,
  pose: (rig, phase, seed) => {
    const breath = wave(phase, 3);
    const way = seed < 0.5 ? 1 : -1;
    const { down, left } = look(
      phase,
      [
        [0.12, 0.38, 2, 16 * way],
        [0.6, 0.85, 4, -12 * way],
      ],
      0.06,
    );
    const { hips, feet } = seated(rig, 0.0, 0.05);
    const [upper, lower] = armLengths(rig);
    const reach = upper + lower;
    const arm: ArmPose = {
      // Hands rest on the thighs.
      wrist: [-0.045, -reach * 0.735 - 0.003 * breath, reach * 0.52],
      elbow: [0.7, -0.4, -0.8],
      palm: [0, -1, 0],
      fingers: [-0.25, -0.25, 1],
      curl: 16,
    };
    return {
      hips,
      hipsTurn: [-5, 0, 0],
      spine: [3 - 0.4 * breath, left * 0.05, 0.6 * wave(phase, 1)],
      chest: [3 - 0.7 * breath, left * 0.08, 0],
      breath: 0.0035 * breath,
      head: [down - 1 + breath * 0.8, left, 1.2 * wave(phase, 1, 0.2)],
      feet,
      arms: { L: arm, R: arm },
    };
  },
};

/** Height of the keys on every desk in the office. */
const KEYBOARD_HEIGHT = 0.78;

/** Hands move over the keyboard in short bursts. */
const typing: Motion = {
  duration: 8,
  samples: 192,
  pose: (rig, phase, seed) => {
    const breath = wave(phase, 2);
    const way = seed < 0.5 ? 1 : -1;
    const { down, left } = look(
      phase,
      [
        [0.08, 0.4, 0, 9 * way],
        [0.42, 0.56, 7, 0],
        [0.6, 0.9, 0, -8 * way],
      ],
      0.05,
    );
    // A short pause while reading.
    const busy = 1 - 0.95 * pulse(phase, 0.62, 0.8, 0.04);
    const { hips, feet } = seated(rig, 0.07, 0.04);
    const arm = (sign: 1 | -1): ArmPose => {
      const shift = sign > 0 ? 0 : 0.37;
      const tap = Math.max(0, wave(phase, 30, shift)) * busy;
      const drift = wave(phase, 5, shift) * busy;
      return {
        inRoom: true,
        // The fingertips are a hand's length further, on the keys.
        wrist: [
          0.115 + 0.012 * drift,
          KEYBOARD_HEIGHT + 0.052 + 0.006 * tap,
          TYPING_REACH - 0.135 + 0.008 * wave(phase, 3, shift) * busy,
        ],
        elbow: [0.55, -1, -0.35],
        palm: [0, -1, 0],
        fingers: [-0.12, -0.18 - 0.1 * tap, 1],
        curl: 20 + 12 * Math.max(0, wave(phase, 38, shift)) * busy,
      };
    };
    return {
      hips,
      hipsTurn: [2, 0, 0],
      spine: [4 - 0.3 * breath, 0, 0],
      chest: [4 - 0.5 * breath, left * 0.06, 0],
      breath: 0.003 * breath,
      head: [down + 2 + breath * 0.6, left, 0],
      feet,
      arms: { L: arm(1), R: arm(-1) },
    };
  },
};

const mix = (from: Triple, to: Triple, amount: number): Triple => [
  lerp(from[0], to[0], amount),
  lerp(from[1], to[1], amount),
  lerp(from[2], to[2], amount),
];

/** Standing with a colleague: talking with the hands, nodding, listening. */
const talking: Motion = {
  duration: 10,
  samples: 160,
  pose: (rig, phase, seed) => {
    const breath = wave(phase, 3);
    const sway = wave(phase, 1, seed);
    const [upper, lower] = armLengths(rig);
    const reach = upper + lower;
    // Speaks during the first part of the loop and listens afterwards.
    const speech = pulse(phase, 0.02, 0.6, 0.08);
    const nod = pulse(phase, 0.68, 0.84, 0.05) * Math.max(0, wave(phase, 16));
    const arm = (raised: number, beat: number): ArmPose => {
      const low: Triple = [0.02, -reach * 0.8, reach * 0.42];
      const high: Triple = [0.05 + 0.03 * beat, -reach * 0.47, reach * 0.66];
      return {
        wrist: mix(low, high, raised + 0.09 * beat * raised),
        elbow: [0.55, -0.6, -0.8],
        palm: mix([-1, -0.25, 0.1], [-0.55, 0.75, 0.2], raised),
        fingers: mix([-0.5, -0.45, 0.8], [-0.15, 0.25, 1], raised),
        curl: lerp(26, 10, raised),
      };
    };
    const main = arm(
      speech * (0.72 + 0.28 * wave(phase, 2, 0.1)),
      wave(phase, 6),
    );
    const other = arm(
      0.75 * pulse(phase, 0.22, 0.52, 0.09),
      wave(phase, 6, 0.2),
    );
    const mainLeft = seed >= 0.5;
    const way = mainLeft ? 1 : -1;
    return {
      hips: standingHips(rig, 0.013 * sway),
      hipsTurn: [0, sway, 0.8 * sway],
      spine: [1 - 0.3 * breath, 0, -0.8 * sway],
      chest: [1 - 0.6 * breath, 3 * way * speech, -0.3 * sway],
      breath: 0.0035 * breath,
      head: [
        1 + 2 * speech * wave(phase, 5) + 5 * nod,
        -3 * way * speech + 3 * wave(phase, 1, 0.4),
        2.5 * wave(phase, 2, seed),
      ],
      jaw:
        4 *
        speech *
        Math.max(0, wave(phase, 23)) *
        (0.6 + 0.4 * wave(phase, 7)),
      feet: standingFeet(rig),
      arms: { L: mainLeft ? main : other, R: mainLeft ? other : main },
    };
  },
};

/** Sitting at a table: talking with the hands and to everyone. */
const speaking: Motion = {
  duration: 10,
  samples: 180,
  pose: (rig, phase, seed) => {
    const breath = wave(phase, 3);
    const way = seed < 0.5 ? 1 : -1;
    // Only a short breath between two sentences.
    const speech = 1 - 0.8 * pulse(phase, 0.46, 0.58, 0.05);
    const { down, left } = look(
      phase,
      [
        [0.04, 0.4, 0, 14 * way],
        [0.56, 0.9, 1, -14 * way],
      ],
      0.06,
    );
    const { hips, feet } = seated(rig, 0.0, 0.05);
    const [upper, lower] = armLengths(rig);
    const reach = upper + lower;
    const arm = (raised: number, beat: number): ArmPose => {
      const low: Triple = [-0.045, -reach * 0.735, reach * 0.52];
      const high: Triple = [0.04 + 0.03 * beat, -reach * 0.42, reach * 0.62];
      return {
        wrist: mix(low, high, raised + 0.08 * beat * raised),
        elbow: [0.65, -0.5, -0.8],
        palm: mix([0, -1, 0], [-0.55, 0.75, 0.2], raised),
        fingers: mix([-0.25, -0.25, 1], [-0.15, 0.25, 1], raised),
        curl: lerp(16, 10, raised),
      };
    };
    const main = arm(
      speech * (0.7 + 0.2 * wave(phase, 2, 0.1)),
      wave(phase, 5),
    );
    const other = arm(
      0.65 * pulse(phase, 0.62, 0.92, 0.1),
      wave(phase, 5, 0.2),
    );
    const mainLeft = seed >= 0.5;
    return {
      hips,
      hipsTurn: [-3, 0, 0],
      spine: [4 - 0.3 * breath, left * 0.06, 0.6 * wave(phase, 1)],
      chest: [4 - 0.6 * breath, left * 0.1, 0],
      breath: 0.0035 * breath,
      head: [
        down + 2 * speech * wave(phase, 5),
        left,
        2 * wave(phase, 2, seed),
      ],
      jaw:
        4 *
        speech *
        Math.max(0, wave(phase, 21)) *
        (0.6 + 0.4 * wave(phase, 7)),
      feet,
      arms: { L: mainLeft ? main : other, R: mainLeft ? other : main },
    };
  },
};

export const MOTIONS: Record<AnimationState, Motion> = {
  idle,
  walking,
  sitting,
  typing,
  talking,
  speaking,
};

/** Prepares one looping movement for one person. */
export function createClip(
  rig: Rig,
  state: AnimationState,
  seed = 0,
): AnimationClip {
  const { duration, samples, pose } = MOTIONS[state];
  const times = new Float32Array(samples + 1);
  const rotations = new Map<string, Float32Array>();
  const hips = new Float32Array((samples + 1) * 3);
  const chest = new Float32Array((samples + 1) * 3);
  for (let i = 0; i <= samples; i++) {
    times[i] = (i / samples) * duration;
    // The last pose is the first one again, without rounding differences.
    const solved = solvePose(rig, pose(rig, (i % samples) / samples, seed));
    solved.hips.toArray(hips, i * 3);
    solved.chest.toArray(chest, i * 3);
    for (const [name, rotation] of solved.rotations) {
      if (!rig.joints.has(name)) continue;
      let values = rotations.get(name);
      if (!values) {
        values = new Float32Array((samples + 1) * 4);
        rotations.set(name, values);
      }
      rotation.normalize().toArray(values, i * 4);
    }
  }
  const node = (name: string) => `${rig.name}-${name}`;
  return new AnimationClip(state, duration, [
    new VectorKeyframeTrack(`${node('hips')}.position`, times, hips),
    new VectorKeyframeTrack(`${node('chest')}.position`, times, chest),
    ...[...rotations].map(
      ([name, values]) =>
        new QuaternionKeyframeTrack(`${node(name)}.quaternion`, times, values),
    ),
  ]);
}
