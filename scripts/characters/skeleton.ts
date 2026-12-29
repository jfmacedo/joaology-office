// The joints every character shares, and how clothes and skin follow them.

import { Quaternion, Vector3 } from 'three';
import { smoothstep, stick, type Shape, type Vec } from './shapes.ts';
import type { Bind, Weights } from './sculpture.ts';

export const BONES = [
  ['hips', null],
  ['spine', 'hips'],
  ['chest', 'spine'],
  ['neck', 'chest'],
  ['head', 'neck'],
  ['upperArmL', 'chest'],
  ['lowerArmL', 'upperArmL'],
  ['handL', 'lowerArmL'],
  ['upperArmR', 'chest'],
  ['lowerArmR', 'upperArmR'],
  ['handR', 'lowerArmR'],
  ['upperLegL', 'hips'],
  ['lowerLegL', 'upperLegL'],
  ['footL', 'lowerLegL'],
  ['upperLegR', 'hips'],
  ['lowerLegR', 'upperLegR'],
  ['footR', 'lowerLegR'],
] as const;
export type BoneName = (typeof BONES)[number][0];

/** Joint positions while sculpting, on the character's left (positive X). */
export interface Frame {
  shoulder: Vec;
  elbow: Vec;
  wrist: Vec;
  hip: Vec;
  knee: Vec;
  ankle: Vec;
  neck: number;
  headPivot: number;
}

/** Arms are sculpted slightly away from the body, then bent by the joints. */
const ARM_ANGLE = (35 * Math.PI) / 180;
export const ARM_DIRECTION: Vec = [
  Math.sin(ARM_ANGLE),
  -Math.cos(ARM_ANGLE),
  0,
];
export const UPPER_ARM = 0.265;
export const LOWER_ARM = 0.235;

export function createFrame(
  shoulderX: number,
  shoulderY: number,
  hipX: number,
): Frame {
  const along = (distance: number): Vec => [
    shoulderX + ARM_DIRECTION[0] * distance,
    shoulderY + ARM_DIRECTION[1] * distance,
    -0.005,
  ];
  return {
    shoulder: along(0),
    elbow: along(UPPER_ARM),
    wrist: along(UPPER_ARM + LOWER_ARM),
    hip: [hipX, 0.86, 0],
    knee: [hipX + 0.006, 0.47, 0.004],
    ankle: [hipX + 0.012, 0.09, -0.02],
    neck: shoulderY + 0.07,
    headPivot: 1.46,
  };
}

export function jointPositions(frame: Frame): Record<BoneName, Vec> {
  const right = ([x, y, z]: Vec): Vec => [-x, y, z];
  return {
    hips: [0, 0.92, 0],
    spine: [0, 1.02, 0],
    chest: [0, 1.16, 0],
    neck: [0, frame.neck, -0.005],
    head: [0, frame.headPivot, 0],
    upperArmL: frame.shoulder,
    lowerArmL: frame.elbow,
    handL: frame.wrist,
    upperArmR: right(frame.shoulder),
    lowerArmR: right(frame.elbow),
    handR: right(frame.wrist),
    upperLegL: frame.hip,
    lowerLegL: frame.knee,
    footL: frame.ankle,
    upperLegR: right(frame.hip),
    lowerLegR: right(frame.knee),
    footR: right(frame.ankle),
  };
}

const along = (p: Vec, joint: Vec) =>
  (Math.abs(p[0]) - joint[0]) * ARM_DIRECTION[0] +
  (p[1] - joint[1]) * ARM_DIRECTION[1];

export const onHead: Bind = () => ({ head: 1 });

export const onFoot: Bind = ([x]) => (x > 0 ? { footL: 1 } : { footR: 1 });

export const onNeck =
  (frame: Frame): Bind =>
  ([, y]) => {
    const head = smoothstep(frame.neck + 0.01, frame.headPivot + 0.02, y);
    const chest = 1 - smoothstep(frame.neck - 0.05, frame.neck + 0.01, y);
    return { chest, neck: (1 - chest) * (1 - head), head: (1 - chest) * head };
  };

/** For bare forearms and hands. */
export const onArm =
  (frame: Frame): Bind =>
  (p) => {
    const hand = smoothstep(-0.015, 0.02, along(p, frame.wrist));
    const lower = smoothstep(-0.045, 0.045, along(p, frame.elbow));
    return p[0] > 0
      ? {
          handL: hand,
          lowerArmL: (1 - hand) * lower,
          upperArmL: (1 - hand) * (1 - lower),
        }
      : {
          handR: hand,
          lowerArmR: (1 - hand) * lower,
          upperArmR: (1 - hand) * (1 - lower),
        };
  };

export const onLeg =
  (frame: Frame): Bind =>
  ([x, y]) => {
    const leg = 1 - smoothstep(frame.hip[1] - 0.09, frame.hip[1] + 0.04, y);
    const lower = 1 - smoothstep(frame.knee[1] - 0.05, frame.knee[1] + 0.05, y);
    const left = smoothstep(-0.025, 0.025, x);
    return {
      hips: 1 - leg,
      upperLegL: leg * left * (1 - lower),
      lowerLegL: leg * left * lower,
      upperLegR: leg * (1 - left) * (1 - lower),
      lowerLegR: leg * (1 - left) * lower,
    };
  };

/** For shirts and jackets, including their sleeves. */
export function onTorso(frame: Frame, torso: Shape): Bind {
  const arm = stick(frame.shoulder, frame.wrist, 0.05, 0.05);
  return (p) => {
    const [x, y, z] = p;
    const side = Math.abs(x);
    const near = smoothstep(-0.015, 0.03, torso(x, y, z) - arm(side, y, z));
    const outer = smoothstep(-0.02, 0.075, along(p, frame.shoulder)) * near;
    const lower = smoothstep(-0.045, 0.045, along(p, frame.elbow));
    const hips = 1 - smoothstep(0.96, 1.05, y);
    const chest = smoothstep(1.08, 1.2, y);
    const body = 1 - outer;
    const weights: Weights = {
      hips: body * hips,
      spine: body * (1 - hips) * (1 - chest),
      chest: body * (1 - hips) * chest,
    };
    weights[x > 0 ? 'upperArmL' : 'upperArmR'] = outer * (1 - lower);
    weights[x > 0 ? 'lowerArmL' : 'lowerArmR'] = outer * lower;
    return weights;
  };
}

/** Where a hand goes, seen from the character: its own side is positive X. */
export interface ArmStance {
  wrist: Vec;
  /** Direction in which the elbow points. */
  elbow: Vec;
  /** Where the palm faces, if not towards the body. */
  palm?: Vec;
  /** Where the fingers point, if not along the forearm. */
  fingers?: Vec;
}
export interface Stance {
  left: ArmStance;
  right: ArmStance;
  /** Degrees: up, to the left, leaning to the left. */
  head: Vec;
  /** Degrees each leg is spread. */
  legs?: readonly [left: number, right: number];
}

/** Joint rotations as quaternions, relative to the sculpted pose. */
export type Pose = Partial<Record<BoneName, number[]>>;

export function poseJoints(frame: Frame, stance: Stance): Pose {
  const radians = Math.PI / 180;
  const turn = (axis: Vec, degrees: number) =>
    new Quaternion().setFromAxisAngle(new Vector3(...axis), degrees * radians);
  const pose: Partial<Record<BoneName, Quaternion>> = {};
  const [up, left, lean] = stance.head;
  const head = turn([0, 1, 0], left)
    .multiply(turn([1, 0, 0], -up))
    .multiply(turn([0, 0, 1], -lean));
  // The neck takes a share of the movement.
  pose.neck = new Quaternion().slerp(head, 0.35);
  pose.head = pose.neck.clone().invert().multiply(head);
  const [legL, legR] = stance.legs ?? [0, 0];
  pose.upperLegL = turn([0, 0, 1], legL);
  pose.footL = turn([0, 0, 1], -legL);
  pose.upperLegR = turn([0, 0, 1], -legR);
  pose.footR = turn([0, 0, 1], legR);
  for (const [name, sign] of [
    ['left', 1],
    ['right', -1],
  ] as const) {
    const arm = stance[name];
    const own = ([x, y, z]: Vec) => new Vector3(x * sign, y, z);
    const shoulder = own(frame.shoulder);
    const reach = own(arm.wrist).sub(shoulder);
    const distance = Math.min(reach.length(), UPPER_ARM + LOWER_ARM - 0.004);
    reach.normalize();
    const base =
      (UPPER_ARM ** 2 - LOWER_ARM ** 2 + distance ** 2) / (2 * distance);
    const height = Math.sqrt(Math.max(UPPER_ARM ** 2 - base ** 2, 0));
    const pole = own(arm.elbow);
    pole.addScaledVector(reach, -pole.dot(reach)).normalize();
    const elbow = reach
      .clone()
      .multiplyScalar(base)
      .addScaledVector(pole, height);
    const wrist = reach.clone().multiplyScalar(distance);
    const rest = own(ARM_DIRECTION);
    const upper = new Quaternion().setFromUnitVectors(
      rest,
      elbow.clone().normalize(),
    );
    const forearm = wrist.sub(elbow).normalize();
    // Bends the elbow from the upper arm's direction, so sleeves do not wring.
    const lower = new Quaternion()
      .setFromUnitVectors(elbow.clone().normalize(), forearm)
      .multiply(upper);
    const aim = arm.fingers ? own(arm.fingers).normalize() : forearm;
    const bend = new Quaternion().setFromUnitVectors(forearm, aim);
    // The forearm turns half of the way with the palm, as in real arms.
    const half = lower.clone();
    const hand = bend.clone().multiply(lower);
    if (arm.palm) {
      const facing = new Vector3(ARM_DIRECTION[1] * sign, -ARM_DIRECTION[0], 0);
      facing.applyQuaternion(hand).projectOnPlane(aim).normalize();
      const wanted = own(arm.palm).projectOnPlane(aim).normalize();
      const angle = Math.atan2(
        facing.clone().cross(wanted).dot(aim),
        facing.dot(wanted),
      );
      hand.premultiply(new Quaternion().setFromAxisAngle(aim, angle));
      half.premultiply(new Quaternion().setFromAxisAngle(forearm, angle / 2));
    }
    const suffix = sign > 0 ? 'L' : 'R';
    pose[`upperArm${suffix}`] = upper;
    pose[`lowerArm${suffix}`] = upper.clone().invert().multiply(half);
    pose[`hand${suffix}`] = half.clone().invert().multiply(hand);
  }
  return Object.fromEntries(
    Object.entries(pose).map(([bone, turned]) => [bone, turned.toArray()]),
  );
}
