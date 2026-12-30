// The eight approved characters. Faces, hair, clothes and stance follow the
// owner's reference; every shape is original. Clothing colours are personal
// styles, listed in docs/ASSETS.md, and do not follow the departments.

import { Body, type Build } from './body.ts';
import type { FinishedCharacter } from './glb.ts';
import { Head } from './head.ts';
import type { Point2 } from './shapes.ts';
import { Sculpture } from './sculpture.ts';
import { jointPositions, poseJoints, type Stance } from './skeleton.ts';

const MALE: Build = {
  shoulder: [0.15, 1.302],
  hipX: 0.078,
  neck: 0.05,
  arms: 1,
  legs: 1,
  sections: [
    [0.68, 0.13, 0.08],
    [0.8, 0.142, 0.092],
    [0.88, 0.142, 0.104],
    [0.97, 0.132, 0.099],
    [1.08, 0.138, 0.102],
    [1.2, 0.156, 0.111, 0.002],
    [1.28, 0.158, 0.104],
    [1.335, 0.13, 0.086, -0.005],
    [1.375, 0.082, 0.067, -0.008],
    [1.42, 0.056, 0.054, -0.006],
    [1.5, 0.056, 0.054, -0.006],
  ],
};
const FEMALE: Build = {
  shoulder: [0.122, 1.276],
  hipX: 0.074,
  neck: 0.0385,
  arms: 0.84,
  legs: 0.93,
  sections: [
    [0.68, 0.128, 0.08],
    [0.8, 0.138, 0.092],
    [0.87, 0.138, 0.103],
    [0.97, 0.112, 0.087],
    [1.05, 0.105, 0.083],
    [1.16, 0.122, 0.102, 0.009],
    [1.23, 0.126, 0.097, 0.007],
    [1.3, 0.104, 0.074],
    [1.345, 0.064, 0.055, -0.005],
    [1.39, 0.044, 0.043, -0.004],
    [1.5, 0.044, 0.043, -0.004],
  ],
};
const slimmer = (build: Build, width: number, limbs: number): Build => ({
  ...build,
  shoulder: [build.shoulder[0] * width, build.shoulder[1]],
  arms: build.arms * limbs,
  legs: build.legs * limbs,
  sections: build.sections.map(([y, w, d, s = 0]) => [
    y,
    w * width,
    d * width,
    s,
  ]),
});

const STRAIGHT = [0.08, 0.063, 0.057] as const;
const TAPERED = [0.081, 0.06, 0.046] as const;

/** One hand in the trouser pocket. */
const pocket = (width = 0.142, height = 0.945) => ({
  wrist: [width, height, 0.068] as const,
  elbow: [1, 0, -0.8] as const,
  fingers: [-0.34, -0.85, -0.5] as const,
  palm: [-1, 0, -0.35] as const,
});
const hanging = {
  wrist: [0.225, 0.845, 0.045] as const,
  elbow: [0.6, 0, -1] as const,
};
/** Arms folded: the left hand is tucked in, the right one rests on top. */
const folded = (reach: number, depth: number, height: number) => ({
  left: {
    wrist: [-reach, height - 0.012, depth - 0.02] as const,
    elbow: [1, -0.9, 0.3] as const,
    fingers: [-1, 0.1, -0.75] as const,
    palm: [0.3, 0, -1] as const,
  },
  right: {
    wrist: [-reach, height + 0.03, depth + 0.024] as const,
    elbow: [1, -0.9, 0.3] as const,
    fingers: [-1, 0.25, -0.5] as const,
    palm: [-0.3, -0.35, -1] as const,
  },
});

interface Person {
  id: string;
  height: number;
  sculpt: (sculpture: Sculpture) => Body;
  stance: Stance;
}

const PEOPLE: readonly Person[] = [
  {
    id: 'joao',
    height: 1.82,
    sculpt: (sculpture) => {
      const skin = '#e8ab80';
      const hair = '#50301f';
      const head = new Head(sculpture, {
        skin,
        blush: '#d17a5c',
        jaw: 1,
        cheeks: 1,
        nose: 1.12,
        eyes: '#5a3218',
        eyeSize: 1,
        brows: { colour: '#2c1912', thickness: 0.0072, lift: 0 },
        lips: { colour: '#b9685a', thickness: 0.0036 },
      });
      head.addBeard('#432a1f', 0.0085, 0.004);
      head.addSweptHair(hair);
      head.addGlasses(false);
      const body = new Body(sculpture, MALE);
      body.addNeck(skin);
      body.addArms(skin, false);
      body.addTrousers('#2b2a2e', 0.075, STRAIGHT);
      body.addShoes('dress', '#1f1e22', '#121214', skin, '#36353b');
      body.addTop({
        colour: '#f6f4f1',
        offset: 0.006,
        hem: 0.925,
        flare: 0.004,
        sleeve: -1,
        sleeveWidth: 1,
        neckline: 0.05,
        triangles: 520,
      });
      addBlazer(body, '#24505f', '#1d4350', 0.83, 1.06);
      return body;
    },
    stance: {
      left: pocket(),
      right: pocket(),
      head: [16, 9, 3],
      legs: [2.2, 1],
    },
  },
  {
    id: 'sophie',
    height: 1.69,
    sculpt: (sculpture) => {
      const skin = '#f0b896';
      const head = new Head(sculpture, {
        skin,
        blush: '#e78872',
        jaw: 0.9,
        cheeks: 1.02,
        nose: 0.84,
        eyes: '#5b3017',
        eyeSize: 1.1,
        lashes: true,
        brows: { colour: '#3d2219', thickness: 0.0042, lift: 0.004 },
        lips: { colour: '#c9584f', thickness: 0.0046 },
      });
      head.addBob('#573426');
      head.addEarrings('pearl', '#f3e3c3');
      const body = new Body(sculpture, FEMALE);
      body.addNeck(skin);
      body.addArms(skin, false);
      body.addTrousers('#c9a477', 0.135, TAPERED);
      body.addShoes('flat', '#a5672d', '#7c4a20', skin);
      const blouse = body.addTop({
        colour: '#f4ece6',
        offset: 0.005,
        hem: 0.95,
        sleeve: -1,
        sleeveWidth: 1,
        neckline: 0.105,
        triangles: 520,
      });
      addShirtCollar(body, blouse, '#f8f1eb', 1.352, 0.034);
      body.addBelt('#7a4a26', '#d6a64c');
      addBlazer(body, '#38426b', '#30395e', 0.82, 1.03, {
        flare: 0.018,
        waist: 0.012,
      });
      return body;
    },
    stance: {
      ...folded(0.035, 0.165, 1.12),
      head: [17, -7, -4],
      legs: [1.5, 0],
    },
  },
  {
    id: 'will',
    height: 1.83,
    sculpt: (sculpture) => {
      const skin = '#8c5236';
      const head = new Head(sculpture, {
        skin,
        blush: '#74341f',
        jaw: 0.94,
        cheeks: 0.96,
        nose: 1.14,
        eyes: '#3b1f12',
        eyeSize: 1.02,
        brows: { colour: '#19110f', thickness: 0.0066, lift: 0.002 },
        lips: { colour: '#8d4a3b', thickness: 0.0042 },
      });
      head.addBeard('#2b1f1b', 0.0055, 0);
      head.addCurls('#2f2623', 0.0175, 0.012, 190);
      const body = new Body(sculpture, slimmer(MALE, 0.93, 0.93));
      body.addNeck(skin);
      body.addArms(skin, false);
      body.addTrousers('#55525a', 0.08, STRAIGHT);
      body.addShoes('dress', '#6f3b20', '#2c1a12', skin, '#8f5a36');
      body.addTop({
        colour: '#efe2cd',
        offset: 0.006,
        hem: 0.93,
        flare: 0.004,
        sleeve: -1,
        sleeveWidth: 1,
        neckline: 0.05,
        triangles: 520,
      });
      addBlazer(body, '#712a3a', '#5f2230', 0.83, 1.06);
      return body;
    },
    stance: {
      left: pocket(0.134),
      right: pocket(0.134),
      head: [15, 10, 3],
      legs: [1.5, 2],
    },
  },
  {
    id: 'julia',
    height: 1.7,
    sculpt: (sculpture) => {
      const skin = '#f3b490';
      const head = new Head(sculpture, {
        skin,
        blush: '#ea7f66',
        jaw: 0.9,
        cheeks: 1.05,
        nose: 0.86,
        eyes: '#6b3a1c',
        eyeSize: 1.08,
        lashes: true,
        brows: { colour: '#93401c', thickness: 0.0044, lift: 0.006 },
        lips: { colour: '#cf5f50', thickness: 0.0042 },
        freckles: '#c9764f',
      });
      head.addPonytail('#a4431c', '#d66c37');
      head.addGlasses(true);
      const body = new Body(sculpture, FEMALE);
      body.addNeck(skin);
      body.addArms(skin, true);
      body.addTrousers('#4a6a9a', 0.13, TAPERED);
      body.addShoes('sneaker', '#efe9e4', '#ffffff', skin, '#ffffff');
      body.addTop({
        colour: '#f3e6d2',
        offset: 0.005,
        hem: 0.965,
        sleeve: -1,
        sleeveWidth: 1,
        neckline: 0.048,
        triangles: 480,
      });
      const opening: Point2[] = [
        [0.72, 0.082],
        [0.95, 0.066],
        [1.15, 0.056],
        [1.3, 0.052],
        [1.38, 0.046],
      ];
      const cardigan = body.addTop({
        colour: '#b5614a',
        offset: 0.021,
        hem: 0.74,
        flare: 0.02,
        sleeve: 0.45,
        sleeveWidth: 1.16,
        cuff: 0.006,
        opening,
        triangles: 1900,
      });
      // Ribbed edge and pockets.
      body.addDecal(
        cardigan,
        0.007,
        [
          [0.08, 0.744],
          [0.107, 0.744],
          [0.09, 0.95],
          [0.08, 1.15],
          [0.077, 1.3],
          [0.066, 1.36],
          [0.044, 1.36],
          [0.052, 1.3],
          [0.055, 1.15],
          [0.065, 0.95],
        ],
        '#c2725a',
        420,
      );
      body.addDecal(
        cardigan,
        0.008,
        [
          [0.112, 0.775],
          [0.166, 0.775],
          [0.162, 0.9],
          [0.106, 0.9],
        ],
        '#bc6a52',
        160,
      );
      body.addCollar('#c2725a', {
        radius: 0.066,
        height: 0.018,
        thickness: 0.011,
        gap: 0.05,
        triangles: 260,
      });
      return body;
    },
    stance: {
      left: pocket(0.134, 0.915),
      right: pocket(0.134, 0.915),
      head: [16, 8, 5],
      legs: [0, 2],
    },
  },
  {
    id: 'alex',
    height: 1.77,
    sculpt: (sculpture) => {
      const skin = '#e6a679';
      const head = new Head(sculpture, {
        skin,
        blush: '#cb7655',
        jaw: 0.98,
        cheeks: 1,
        nose: 1.08,
        eyes: '#4b2a17',
        eyeSize: 1,
        brows: { colour: '#231713', thickness: 0.0068, lift: -0.001 },
        lips: { colour: '#b8675a', thickness: 0.0036 },
      });
      head.addBeard('#3a2923', 0.005, 0);
      head.addShortHair('#3b2b26');
      const body = new Body(sculpture, MALE);
      body.addNeck(skin);
      body.addArms(skin, true);
      body.addTrousers('#454349', 0.08, STRAIGHT);
      body.addShoes('sneaker', '#29282d', '#e9e4de', skin, '#d9d4cf');
      body.addTop({
        colour: '#242327',
        offset: 0.006,
        hem: 0.915,
        flare: 0.005,
        sleeve: -1,
        sleeveWidth: 1,
        neckline: 0.045,
        triangles: 480,
      });
      const shirt = body.addTop({
        colour: '#44424a',
        offset: 0.017,
        hem: 0.835,
        flare: 0.012,
        sleeve: 0.34,
        sleeveWidth: 1.08,
        cuff: 0.006,
        opening: [
          [0.83, 0.075],
          [1.0, 0.055],
          [1.2, 0.046],
          [1.38, 0.05],
        ],
        triangles: 1700,
      });
      addShirtCollar(body, shirt, '#4d4b54', 1.385, 0.05, 0.075);
      body.addDecal(
        shirt,
        0.006,
        [
          [0.062, 1.125],
          [0.13, 1.125],
          [0.132, 1.208],
          [0.06, 1.208],
        ],
        '#4c4a53',
        150,
      );
      body.addDecal(
        shirt,
        0.0095,
        [
          [0.058, 1.192],
          [0.134, 1.192],
          [0.135, 1.22],
          [0.058, 1.22],
        ],
        '#54525c',
        110,
      );
      body.addDecal(
        shirt,
        0.009,
        [
          [0.06, 1.229],
          [0.134, 1.229],
          [0.133, 1.245],
          [0.06, 1.245],
        ],
        '#d8382f',
        90,
      );
      return body;
    },
    stance: {
      left: pocket(),
      right: pocket(),
      head: [15, 8, 2],
      legs: [2, 1.5],
    },
  },
  {
    id: 'paul',
    height: 1.81,
    sculpt: (sculpture) => {
      const skin = '#f0b08a';
      const head = new Head(sculpture, {
        skin,
        blush: '#e67f62',
        jaw: 1.06,
        cheeks: 1.1,
        nose: 1.2,
        eyes: '#5d3418',
        eyeSize: 0.98,
        brows: { colour: '#a24a1c', thickness: 0.0064, lift: 0.001 },
        lips: { colour: '#c4655a', thickness: 0.0038 },
      });
      head.addBeard('#b0501f', 0.0135, 0.022);
      head.addRecedingHair('#b3511f');
      head.addGlasses(false);
      const body = new Body(sculpture, {
        ...slimmer(MALE, 1.1, 1.13),
        neck: 0.054,
        hipX: 0.082,
      });
      body.addNeck(skin);
      body.addArms(skin, true);
      body.addTrousers('#855530', 0.085, STRAIGHT);
      body.addShoes('boot', '#6d3b1f', '#4a2715', skin, '#8f5b36');
      const shirt = body.addTop({
        colour: '#cdbb9c',
        offset: 0.012,
        hem: 0.984,
        sleeve: 0.2,
        sleeveWidth: 1.2,
        cuff: 0.007,
        neckline: 0.05,
        triangles: 1500,
      });
      body.addBelt('#5a3219', '#c08a3e');
      addShirtCollar(body, shirt, '#d8c8ab', 1.385, 0.03);
      body.addDecal(
        shirt,
        0.0045,
        [
          [-0.017, 0.975],
          [0.017, 0.975],
          [0.017, 1.335],
          [-0.017, 1.335],
        ],
        '#d8c8ab',
        130,
        { single: true },
      );
      body.addButtons(
        (x, y, z) => shirt(x, y, z) - 0.0045,
        [
          [0, 1.02],
          [0, 1.27],
          [0, 1.31],
        ],
        '#8a6a48',
      );
      return body;
    },
    stance: {
      ...folded(0.045, 0.2, 1.14),
      head: [16, -8, 3],
      legs: [2.5, 2.5],
    },
  },
  {
    id: 'daniel',
    height: 1.79,
    sculpt: (sculpture) => {
      const skin = '#b57546';
      const head = new Head(sculpture, {
        skin,
        blush: '#994c2d',
        jaw: 0.92,
        cheeks: 1.02,
        nose: 1.06,
        eyes: '#43230f',
        eyeSize: 1.05,
        brows: { colour: '#1f1512', thickness: 0.006, lift: 0.004 },
        lips: { colour: '#a5574a', thickness: 0.004 },
      });
      head.addCurls('#352a29', 0.026, 0.026, 120);
      head.addGlasses(true);
      const body = new Body(sculpture, slimmer(MALE, 0.92, 0.92));
      body.addNeck(skin);
      body.addArms(skin, false);
      body.addTrousers('#46638f', 0.105, STRAIGHT, '#6c88b0');
      body.addShoes('sneaker', '#2f3a63', '#f1ece5', skin, '#f1ece5');
      body.addTop({
        colour: '#f4f2ee',
        offset: 0.006,
        hem: 0.9,
        flare: 0.005,
        sleeve: -1,
        sleeveWidth: 1,
        neckline: 0.045,
        triangles: 480,
      });
      const hoodie = body.addTop({
        colour: '#6b8068',
        offset: 0.024,
        hem: 0.865,
        flare: 0.004,
        sleeve: 0.9,
        sleeveWidth: 1.2,
        cuff: 0.0,
        opening: [
          [0.86, 0.034],
          [1.1, 0.032],
          [1.3, 0.043],
          [1.4, 0.055],
        ],
        triangles: 1700,
      });
      body.addDecal(
        hoodie,
        0.008,
        [
          [0.036, 0.9],
          [0.128, 0.9],
          [0.132, 0.955],
          [0.09, 1.045],
          [0.034, 1.045],
        ],
        '#758a72',
        170,
      );
      body.addDecal(
        hoodie,
        0.006,
        [
          [0.034, 0.866],
          [0.16, 0.866],
          [0.16, 0.893],
          [0.034, 0.893],
        ],
        '#5d715b',
        150,
      );
      // The hood lies on the shoulders.
      body.addCollar('#758a72', {
        radius: 0.096,
        height: 0.034,
        thickness: 0.021,
        gap: 0.034,
        tilt: 0.42,
        base: 1.392,
        triangles: 720,
      });
      for (const side of [1, -1]) {
        sculpture.addTube({
          points: [
            [0.052 * side, 1.335, 0.112],
            [0.055 * side, 1.27, 0.143],
            [0.054 * side, 1.2, 0.149],
          ],
          radius: 0.0048,
          colour: '#efe6da',
          bind: () => ({ chest: 1 }),
        });
      }
      return body;
    },
    stance: {
      left: pocket(0.134, 0.965),
      right: pocket(0.134, 0.965),
      head: [15, 9, 5],
      legs: [2, 1],
    },
  },
  {
    id: 'charlotte',
    height: 1.72,
    sculpt: (sculpture) => {
      const skin = '#f4bd9b';
      const head = new Head(sculpture, {
        skin,
        blush: '#ec8c77',
        jaw: 0.9,
        cheeks: 1.03,
        nose: 0.84,
        eyes: '#6a401f',
        eyeSize: 1.1,
        lashes: true,
        brows: { colour: '#94673a', thickness: 0.0042, lift: 0.005 },
        lips: { colour: '#cb5a52', thickness: 0.0047 },
      });
      head.addWaves('#c08a41', '#eec479');
      head.addEarrings('hoop', '#d9a13c');
      const body = new Body(sculpture, FEMALE);
      body.addNeck(skin);
      body.addArms(skin, true);
      body.addTrousers('#2b292e', 0.12, [0.08, 0.063, 0.057]);
      body.addShoes('loafer', '#232127', '#151417', skin);
      const blouse = body.addTop({
        colour: '#f8f6f3',
        offset: 0.005,
        hem: 0.95,
        sleeve: -1,
        sleeveWidth: 1,
        neckline: 0.1,
        triangles: 520,
      });
      addShirtCollar(body, blouse, '#fbfaf8', 1.352, 0.034);
      body.addBelt('#2a2529', '#d9a94a');
      addBlazer(body, '#c98f95', '#bb8087', 0.79, 1.02, {
        flare: 0.02,
        waist: 0.05,
        sleeve: 0.5,
      });
      return body;
    },
    stance: {
      left: hanging,
      right: pocket(0.134, 0.93),
      head: [17, 6, -5],
      legs: [1.5, 1],
    },
  },
];

function addBlazer(
  body: Body,
  colour: string,
  darker: string,
  hem: number,
  close: number,
  options: { flare?: number; waist?: number; sleeve?: number } = {},
) {
  const { flare = 0.012, waist = 0.045, sleeve = 1 } = options;
  const top = body.frame.neck - 0.005;
  const opening: Point2[] = [
    [hem, waist + 0.045],
    [close - 0.03, waist],
    [close + 0.12, waist * 0.5 + 0.026],
    [top - 0.05, 0.05],
    [top + 0.02, 0.05],
  ];
  const cloth = body.addTop({
    colour,
    offset: 0.016,
    hem,
    flare,
    sleeve: sleeve === 1 ? 0.97 : sleeve,
    sleeveWidth: 1.04,
    ...(sleeve < 1 && { cuff: 0.005 }),
    opening,
    triangles: 1800,
  });
  const inner = waist * 0.5 + 0.026;
  body.addDecal(
    cloth,
    0.0085,
    [
      [0.044, top + 0.004],
      [0.074, top - 0.012],
      [0.102, top - 0.1],
      [0.082, top - 0.112],
      [0.1, top - 0.13],
      [inner + 0.02, close + 0.07],
      [waist + 0.002, close - 0.01],
      [inner - 0.004, close + 0.12],
      [0.046, top - 0.06],
    ],
    darker,
    360,
  );
  body.addCollar(darker, {
    radius: body.frame.shoulder[0] * 0.33 + 0.022,
    height: 0.019,
    thickness: 0.0095,
    gap: 0.036,
    triangles: 260,
  });
  body.addDecal(
    cloth,
    0.006,
    [
      [0.088, close - 0.125],
      [0.146, close - 0.118],
      [0.146, close - 0.092],
      [0.088, close - 0.099],
    ],
    darker,
    80,
  );
  body.addButtons(cloth, [[waist + 0.012, close - 0.035]], '#1b1a20');
}

function addShirtCollar(
  body: Body,
  surface: Parameters<Body['addDecal']>[0],
  colour: string,
  y: number,
  inner: number,
  spread = 0.062,
) {
  body.addCollar(colour, {
    radius: body.frame.shoulder[0] * 0.33 + 0.012,
    height: 0.017,
    thickness: 0.006,
    gap: inner * 0.7,
    triangles: 220,
  });
  body.addDecal(
    surface,
    0.009,
    [
      [inner * 0.75, y],
      [spread, y - 0.018],
      [spread + 0.006, y - 0.078],
      [inner, y - 0.062],
      [inner * 0.45, y - 0.03],
    ],
    colour,
    110,
  );
}

/** Height of the sculpted figures before scaling. */
const SCULPTED_HEIGHT = 1.76;

export const CHARACTER_IDS = PEOPLE.map(({ id }) => id);

export function sculptCharacter(id: string): FinishedCharacter {
  const person = PEOPLE.find((candidate) => candidate.id === id);
  if (!person) throw new Error(`Unknown character: ${id}`);
  const sculpture = new Sculpture();
  const { frame } = person.sculpt(sculpture);
  return {
    name: id,
    scale: person.height / SCULPTED_HEIGHT,
    joints: jointPositions(frame),
    pose: poseJoints(frame, person.stance),
    full: sculpture.finish(false),
    simple: sculpture.finish(true),
  };
}
