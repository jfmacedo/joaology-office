import { MathUtils, Matrix4, Quaternion, Vector3, type Object3D } from 'three';

/**
 * Turns a description of a body, such as where the feet and hands are, into
 * joint rotations. Only used while preparing animations, never while drawing.
 *
 * All positions are in metres in the character's own space: X to the left, Y up
 * and Z forward. In the modelled pose no joint is rotated, so a joint's
 * rotation says directly how its part of the body is turned.
 */

export type Triple = readonly [x: number, y: number, z: number];

const SIDES = [
  ['L', 1],
  ['R', -1],
] as const;
type Side = 'L' | 'R';

export interface Rig {
  /** Joint names start with this. */
  name: string;
  /** Joint positions in the modelled pose. */
  joints: ReadonlyMap<string, Vector3>;
  /** Joint rotations of the approved stance. */
  stance: ReadonlyMap<string, Quaternion>;
}

/** Must be read before anything has moved the joints. */
export function readRig(root: Object3D): Rig {
  const joints = new Map<string, Vector3>();
  const stance = new Map<string, Quaternion>();
  const prefix = `${root.name}-`;
  const visit = (object: Object3D, origin: Vector3) => {
    for (const child of object.children) {
      if (!(child as { isBone?: boolean }).isBone) continue;
      const joint = child.name.slice(prefix.length);
      const position = origin.clone().add(child.position);
      joints.set(joint, position);
      stance.set(joint, child.quaternion.clone());
      visit(child, position);
    }
  };
  visit(root, new Vector3());
  return { name: root.name, joints, stance };
}

export interface FootPose {
  ankle: Triple;
  /** Degrees the toes point up. Negative raises the heel. */
  pitch: number;
  /** Degrees the foot points outwards. */
  out?: number;
}

export interface ArmPose {
  /**
   * Relative to the shoulder and turned with the chest, or with `inRoom` in the
   * character's own space, for hands on a table. X is outwards.
   */
  wrist: Triple;
  /** Direction in which the elbow points; X is outwards. */
  elbow: Triple;
  /** Where the palm faces, if not towards the body. */
  palm?: Triple;
  /** Where the fingers point, if not along the forearm. */
  fingers?: Triple;
  /** Degrees the fingers are closed. */
  curl?: number;
  inRoom?: boolean;
}

/** Degrees: leaning forward, turned to the left, leaning to the left. */
export type Turn = Triple;

export interface BodyPose {
  /** Position of the hips. */
  hips: Triple;
  hipsTurn?: Turn;
  spine?: Turn;
  chest?: Turn;
  /** Metres the chest rises while breathing in. */
  breath?: number;
  /** Relative to the approved stance if `keepStance` is set. */
  head?: Turn;
  /** Degrees the mouth is open. */
  jaw?: number;
  feet: Record<Side, FootPose>;
  /** Left out: the arms stay as in the approved stance. */
  arms?: Record<Side, ArmPose>;
  /** Starts from the approved stance of the head. */
  keepStance?: boolean;
}

export interface SolvedPose {
  rotations: Map<string, Quaternion>;
  hips: Vector3;
  /** The chest joint, relative to the spine. */
  chest: Vector3;
}

const vector = ([x, y, z]: Triple) => new Vector3(x, y, z);
const X = new Vector3(1, 0, 0);
const Y = new Vector3(0, 1, 0);
const Z = new Vector3(0, 0, 1);

export function turned([forward, left, lean]: Turn): Quaternion {
  const about = (axis: Vector3, degrees: number) =>
    new Quaternion().setFromAxisAngle(axis, MathUtils.degToRad(degrees));
  return about(Y, left).multiply(about(X, forward)).multiply(about(Z, -lean));
}

export function joint(rig: Rig, name: string): Vector3 {
  const found = rig.joints.get(name);
  if (!found) throw new Error(`${rig.name} has no joint ${name}`);
  return found;
}

/** Where the middle joint of a limb goes, bending towards a direction. */
function bend(
  start: Vector3,
  end: Vector3,
  upper: number,
  lower: number,
  towards: Vector3,
): { middle: Vector3; end: Vector3 } {
  const reach = end.clone().sub(start);
  const distance = Math.min(reach.length(), (upper + lower) * 0.9995);
  reach.normalize();
  const base = (upper ** 2 - lower ** 2 + distance ** 2) / (2 * distance);
  const height = Math.sqrt(Math.max(upper ** 2 - base ** 2, 0));
  const pole = towards.clone().projectOnPlane(reach).normalize();
  return {
    middle: start
      .clone()
      .addScaledVector(reach, base)
      .addScaledVector(pole, height),
    end: start.clone().addScaledVector(reach, distance),
  };
}

/** The turn from one direction to another that keeps a sideways axis. */
function aimed(
  from: Vector3,
  to: Vector3,
  fromSide: Vector3,
  toSide: Vector3,
): Quaternion {
  const basis = (direction: Vector3, side: Vector3) => {
    const y = direction.clone().normalize();
    const x = side.clone().projectOnPlane(y).normalize();
    return new Quaternion().setFromRotationMatrix(
      new Matrix4().makeBasis(x, y, x.clone().cross(y)),
    );
  };
  return basis(to, toSide).multiply(basis(from, fromSide).invert());
}

export const legLength = (rig: Rig) =>
  joint(rig, 'lowerLegL').distanceTo(joint(rig, 'upperLegL')) +
  joint(rig, 'footL').distanceTo(joint(rig, 'lowerLegL'));

export const armLengths = (rig: Rig) =>
  [
    joint(rig, 'lowerArmL').distanceTo(joint(rig, 'upperArmL')),
    joint(rig, 'handL').distanceTo(joint(rig, 'lowerArmL')),
  ] as const;

export function solvePose(rig: Rig, pose: BodyPose): SolvedPose {
  const rotations = new Map<string, Quaternion>();
  const at = (name: string) => joint(rig, name);
  const between = (from: string, to: string) => at(to).clone().sub(at(from));
  /** Stores a rotation given in the character's space. */
  const set = (name: string, whole: Quaternion, parent: Quaternion) => {
    rotations.set(name, parent.clone().invert().multiply(whole));
  };

  const hips = vector(pose.hips);
  const hipsTurn = turned(pose.hipsTurn ?? [0, 0, 0]);
  rotations.set('hips', hipsTurn);
  rotations.set('spine', turned(pose.spine ?? [0, 0, 0]));
  rotations.set('chest', turned(pose.chest ?? [0, 0, 0]));
  const chest = between('spine', 'chest').add(
    new Vector3(0, pose.breath ?? 0, 0),
  );

  const spineTurn = hipsTurn.clone().multiply(rotations.get('spine')!);
  const chestTurn = spineTurn.clone().multiply(rotations.get('chest')!);
  const chestAt = hips
    .clone()
    .add(between('hips', 'spine').applyQuaternion(hipsTurn))
    .add(chest.clone().applyQuaternion(spineTurn));

  // The neck takes a share of the movement.
  const head = turned(pose.head ?? [0, 0, 0]);
  const neck = new Quaternion().slerp(head, 0.4);
  const rest = neck.clone().invert().multiply(head);
  const stance = (name: string) =>
    (pose.keepStance && rig.stance.get(name)) || new Quaternion();
  rotations.set('neck', neck.multiply(stance('neck')));
  rotations.set('head', rest.multiply(stance('head')));
  rotations.set('jaw', turned([pose.jaw ?? 0, 0, 0]));

  for (const [side, sign] of SIDES) {
    const [hip, knee, foot] = [
      `upperLeg${side}`,
      `lowerLeg${side}`,
      `foot${side}`,
    ];
    const { ankle, pitch, out = 0 } = pose.feet[side];
    const start = between('hips', hip).applyQuaternion(hipsTurn).add(hips);
    const forwards = Z.clone().applyAxisAngle(
      Y,
      MathUtils.degToRad(out * sign),
    );
    const thigh = between(hip, knee);
    const shin = between(knee, foot);
    const { middle, end } = bend(
      start,
      vector(ankle),
      thigh.length(),
      shin.length(),
      forwards,
    );
    const upper = middle.clone().sub(start);
    const lower = end.sub(middle);
    // The knee is a hinge, so both halves share its sideways axis.
    const hinge = Y.clone().cross(forwards);
    const upperTurn = aimed(thigh, upper, X, hinge);
    const lowerTurn = aimed(shin, lower, X, hinge);
    const footTurn = turned([-pitch, out * sign, 0]);
    set(hip, upperTurn, hipsTurn);
    set(knee, lowerTurn, upperTurn);
    set(foot, footTurn, lowerTurn);
    // Toes stay on the floor while the heel is raised.
    rotations.set(`toes${side}`, turned([Math.min(pitch, 0) * 0.85, 0, 0]));

    const arm = pose.arms?.[side];
    if (arm) {
      const shoulder = between('chest', `upperArm${side}`)
        .applyQuaternion(chestTurn)
        .add(chestAt);
      const toChest = chestTurn.clone().invert();
      const own = ([x, y, z]: Triple) => new Vector3(x * sign, y, z);
      const aim = (direction: Triple) =>
        arm.inRoom ? own(direction).applyQuaternion(toChest) : own(direction);
      solveArm(rig, side, sign, rotations, {
        wrist: arm.inRoom
          ? own(arm.wrist).sub(shoulder).applyQuaternion(toChest)
          : own(arm.wrist),
        elbow: aim(arm.elbow),
        palm: arm.palm && aim(arm.palm),
        fingers: arm.fingers && aim(arm.fingers),
        curl: arm.curl,
      });
    } else {
      for (const part of ['upperArm', 'lowerArm', 'hand', 'fingers', 'thumb']) {
        const kept = rig.stance.get(part + side);
        if (kept) rotations.set(part + side, kept.clone());
      }
    }
  }
  return { rotations, hips, chest };
}

/** An arm relative to the shoulder and the chest, on its own side. */
interface ChestArm {
  wrist: Vector3;
  elbow: Vector3;
  palm: Vector3 | undefined;
  fingers: Vector3 | undefined;
  curl: number | undefined;
}

function solveArm(
  rig: Rig,
  side: Side,
  sign: 1 | -1,
  rotations: Map<string, Quaternion>,
  arm: ChestArm,
): void {
  const at = (name: string) => joint(rig, name + side);
  const [upperLength, lowerLength] = armLengths(rig);
  const { middle, end } = bend(
    new Vector3(),
    arm.wrist,
    upperLength,
    lowerLength,
    arm.elbow,
  );
  const straight = at('lowerArm').clone().sub(at('upperArm')).normalize();
  const upperDirection = middle.clone().normalize();
  const forearm = end.sub(middle).normalize();
  const upper = new Quaternion().setFromUnitVectors(straight, upperDirection);
  // Bends from the upper arm's direction, so sleeves do not wring.
  const lower = new Quaternion()
    .setFromUnitVectors(upperDirection, forearm)
    .multiply(upper);
  const aim = arm.fingers ? arm.fingers.normalize() : forearm;
  const hand = new Quaternion()
    .setFromUnitVectors(forearm, aim)
    .multiply(lower);
  if (arm.palm) {
    const facing = new Vector3(straight.y * sign, -straight.x * sign, 0)
      .applyQuaternion(hand)
      .projectOnPlane(aim)
      .normalize();
    const wanted = arm.palm.projectOnPlane(aim).normalize();
    const angle = Math.atan2(
      facing.clone().cross(wanted).dot(aim),
      facing.dot(wanted),
    );
    hand.premultiply(new Quaternion().setFromAxisAngle(aim, angle));
    // The forearm turns half of the way with the palm, as in real arms.
    lower.premultiply(new Quaternion().setFromAxisAngle(forearm, angle / 2));
  }
  rotations.set(`upperArm${side}`, upper);
  rotations.set(`lowerArm${side}`, upper.clone().invert().multiply(lower));
  rotations.set(`hand${side}`, lower.clone().invert().multiply(hand));
  // Fingers close towards the palm, around the axis across the hand.
  const curl = MathUtils.degToRad(arm.curl ?? 12);
  rotations.set(
    `fingers${side}`,
    new Quaternion().setFromAxisAngle(Z, -curl * sign),
  );
  rotations.set(`thumb${side}`, new Quaternion());
}
