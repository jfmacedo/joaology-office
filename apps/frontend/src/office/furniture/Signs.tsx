import { useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef, type ReactNode } from 'react';
import {
  CanvasTexture,
  PlaneGeometry,
  SRGBColorSpace,
  type BufferGeometry,
  type Group,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { usePreference } from '../../config/usePreference.ts';
import type { Side } from '@office/shared/office/layout.ts';
import { ViewedFrom } from '../ViewedFrom.tsx';
import { OPPOSITE } from '@office/shared/office/walls.ts';
import type { AssetId } from '@office/shared/office/furniture.ts';
import { DUBLIN_ON_WALL } from './catalogue.ts';
import { CLOCKS, clockHands } from './clocks.ts';
import { DISPLAY_DRAWINGS, DISPLAY_SIZES, type DisplayId } from './displays.ts';
import {
  PLACEMENTS,
  type Placement,
} from '@office/shared/office/placements.ts';
import { SHEET_MARGIN, arrangeSheet } from './signSheet.ts';
import { DISPLAY_FACE, MOBILE_FACE } from './studio.ts';

const FONT = 'system-ui, sans-serif';

interface Sign {
  asset: AssetId;
  /** Size in metres, and pixels per metre. */
  size: readonly [width: number, height: number];
  pixels: number;
  /** Middle of the sign, measured from the asset's origin. */
  offset: readonly [x: number, y: number, z: number];
  /** Bright signs ignore shading, like a lit screen or letters. */
  lit: boolean;
  /** Redrawn every minute. */
  changes?: true;
  /** Draws in metres, from the top left corner. */
  draw: (
    context: CanvasRenderingContext2D,
    index: number,
    names: BrandNames,
  ) => void;
}

/** Names of the owner's brand that are written on signs. */
interface BrandNames {
  office: string;
  company: string;
}

const LANGUAGES = ['English', 'Français', 'Čeština', 'Español'];

function drawFeatureWall(
  context: CanvasRenderingContext2D,
  _index: number,
  { office }: BrandNames,
) {
  context.fillStyle = '#18223a';
  context.fillRect(0, 0, 5, 2.5);
  const shine = context.createRadialGradient(2.5, 0.35, 0.1, 2.5, 0.35, 2.2);
  shine.addColorStop(0, '#46557e');
  shine.addColorStop(1, '#46557e00');
  context.fillStyle = shine;
  context.fillRect(0, 0, 5, 2.5);
  // Small points of light, always in the same places.
  for (let i = 0; i < 130; i++) {
    context.fillStyle = i % 3 === 0 ? '#fff1c9' : '#aebbe0';
    context.beginPath();
    context.arc(
      (i * 0.618034 * 5) % 5,
      (i * 0.414214 * 2.5) % 2.5,
      i % 4 === 0 ? 0.012 : 0.007,
      0,
      Math.PI * 2,
    );
    context.fill();
  }
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.font = `700 0.44px ${FONT}`;
  context.shadowColor = '#ffb45c';
  context.fillStyle = '#fff6e6';
  for (const blur of [60, 26, 0]) {
    context.shadowBlur = blur;
    context.fillText(office, 2.5, 0.31, 4.6);
  }
  context.shadowBlur = 0;
  context.font = `600 0.1px ${FONT}`;
  context.textAlign = 'right';
  // The plane's lower edge is 0.17 m above the floor.
  context.fillText(
    'Dublin',
    2.5 + DUBLIN_ON_WALL[0] - 0.13,
    2.5 - (DUBLIN_ON_WALL[1] - 0.17),
  );
}

function drawClocks(context: CanvasRenderingContext2D) {
  const now = new Date();
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.lineCap = 'round';
  CLOCKS.forEach(({ city, timeZone }, index) => {
    const x = 0.2 + index * 0.4;
    const y = 0.21;
    context.fillStyle = '#fbf9f5';
    context.beginPath();
    context.arc(x, y, 0.155, 0, Math.PI * 2);
    context.fill();
    const hand = (angle: number, length: number, width: number) => {
      context.lineWidth = width;
      context.beginPath();
      context.moveTo(x, y);
      context.lineTo(
        x + Math.sin(angle) * length,
        y - Math.cos(angle) * length,
      );
      context.stroke();
    };
    context.strokeStyle = '#2e3137';
    for (let i = 0; i < 12; i++) {
      const angle = (i * Math.PI) / 6;
      context.lineWidth = 0.008;
      context.beginPath();
      context.moveTo(x + Math.sin(angle) * 0.125, y - Math.cos(angle) * 0.125);
      context.lineTo(x + Math.sin(angle) * 0.14, y - Math.cos(angle) * 0.14);
      context.stroke();
    }
    const { hour, minute } = clockHands(now, timeZone);
    hand(hour, 0.075, 0.02);
    hand(minute, 0.115, 0.012);
    context.fillStyle = '#fbf9f5';
    context.font = `600 0.075px ${FONT}`;
    context.fillText(city, x, 0.45, 0.38);
  });
}

function drawLanguage(context: CanvasRenderingContext2D, index: number) {
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.fillStyle = '#fffdf8';
  context.font = `700 0.14px ${FONT}`;
  context.fillText(LANGUAGES[index] ?? '', 0.34, 0.125, 0.62);
}

const SIGNS: readonly Sign[] = [
  {
    asset: 'feature-wall',
    size: [5, 2.5],
    pixels: 256,
    offset: [0, 1.42, 0.104],
    lit: true,
    draw: drawFeatureWall,
  },
  {
    asset: 'clock-panel',
    size: [2, 0.52],
    pixels: 384,
    offset: [0, 0.26, 0.08],
    lit: false,
    changes: true,
    draw: drawClocks,
  },
  {
    asset: 'language-shelf',
    size: [0.68, 0.24],
    pixels: 384,
    offset: [0, 1.92, 0.145],
    lit: false,
    draw: drawLanguage,
  },
  ...(Object.keys(DISPLAY_SIZES) as DisplayId[]).map((id): Sign => {
    const size = DISPLAY_SIZES[id];
    const mobile = id === 'mobile-display' || id === 'mobile-whiteboard';
    return {
      asset: id,
      size,
      pixels: 256,
      offset: mobile
        ? [0, MOBILE_FACE.y + size[1] / 2, MOBILE_FACE.z]
        : [0, size[1] / 2, DISPLAY_FACE],
      lit: true,
      draw: (context, _index, { company }) => {
        DISPLAY_DRAWINGS[id](context, size, company);
      },
    };
  }),
];

interface PlacedSign {
  sign: Sign;
  placement: Placement;
  /** Counts the copies of the same sign. */
  index: number;
}

const PLACED: readonly PlacedSign[] = SIGNS.flatMap((sign) =>
  PLACEMENTS.filter(({ asset }) => asset === sign.asset).map(
    (placement, index) => ({ sign, placement, index }),
  ),
);
const LIT = PLACED.filter(({ sign }) => sign.lit);
const PRINTED = PLACED.filter(({ sign }) => !sign.lit);

/** Draws signs on one shared picture, so that they can be drawn together. */
function createSheet(
  signs: readonly PlacedSign[],
  scale: number,
  names: BrandNames,
) {
  const { areas, width, height } = arrangeSheet(
    signs.map(({ sign }) => ({
      width: Math.round(sign.size[0] * sign.pixels * scale),
      height: Math.round(sign.size[1] * sign.pixels * scale),
    })),
  );
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 4;
  const context = canvas.getContext('2d');
  // Each sign is drawn on its own first, as copying within a large picture is
  // slow.
  const single = document.createElement('canvas');
  const draw = (selected: (sign: Sign) => boolean) => {
    signs.forEach(({ sign, index }, position) => {
      if (!selected(sign)) return;
      const { x, y, width, height } = areas[position]!;
      single.width = width;
      single.height = height;
      const pen = single.getContext('2d');
      if (!context || !pen) return;
      pen.scale(width / sign.size[0], height / sign.size[1]);
      sign.draw(pen, index, names);
      const m = SHEET_MARGIN;
      if (sign.lit) {
        // A slightly larger copy below keeps the border clean from far away.
        context.drawImage(single, x - m, y - m, width + 2 * m, height + 2 * m);
      }
      context.clearRect(x, y, width, height);
      context.drawImage(single, x, y);
    });
    texture.needsUpdate = true;
  };
  draw(() => true);
  if (!signs.some(({ sign }) => sign.changes)) {
    // The graphics card has its own copy after the first frame.
    texture.onUpdate = () => {
      canvas.width = 0;
      canvas.height = 0;
    };
  }
  return { texture, areas, width, height, draw };
}

/** The faces of all signs that appear and disappear together. */
function signFaces(
  signs: readonly PlacedSign[],
  sheet: ReturnType<typeof createSheet>,
  wall: Side | undefined,
): BufferGeometry | null {
  const faces = signs.flatMap(({ sign, placement }, position) => {
    if (placement.wall !== wall) return [];
    const area = sheet.areas[position]!;
    const face = new PlaneGeometry(...sign.size);
    const uv = face.getAttribute('uv');
    for (let i = 0; i < uv.count; i++) {
      uv.setXY(
        i,
        (area.x + uv.getX(i) * area.width) / sheet.width,
        1 - (area.y + (1 - uv.getY(i)) * area.height) / sheet.height,
      );
    }
    return [
      face
        .translate(...sign.offset)
        .rotateY((placement.turn * Math.PI) / 2)
        .translate(placement.x, placement.y, placement.z),
    ];
  });
  return faces.length > 0 ? mergeGeometries(faces) : null;
}

const WALLS_WITH_SIGNS = [
  undefined,
  ...new Set(PLACED.flatMap(({ placement }) => placement.wall ?? [])),
];

function SignSheet({
  signs,
  scale,
  office,
  company,
  children,
}: BrandNames & {
  signs: readonly PlacedSign[];
  scale: number;
  /** The material for a picture. */
  children: (texture: CanvasTexture) => ReactNode;
}) {
  const invalidate = useThree((state) => state.invalidate);
  const groupRef = useRef<Group>(null);
  const { sheet, groups } = useMemo(() => {
    const sheet = createSheet(signs, scale, { office, company });
    const groups = WALLS_WITH_SIGNS.flatMap((wall) => {
      const geometry = signFaces(signs, sheet, wall);
      return geometry ? [{ wall, geometry }] : [];
    });
    return { sheet, groups };
  }, [signs, scale, office, company]);

  useEffect(
    () => () => {
      sheet.texture.dispose();
      for (const { geometry } of groups) geometry.dispose();
    },
    [sheet, groups],
  );

  useEffect(() => {
    if (!signs.some(({ sign }) => sign.changes)) return;
    // Redraws just after each full minute. This costs a single frame, and none
    // while the wall is hidden.
    let timer: number;
    const schedule = () => {
      timer = window.setTimeout(
        () => {
          sheet.draw((sign) => sign.changes === true);
          if (groupRef.current?.children.some(({ visible }) => visible)) {
            invalidate();
          }
          schedule();
        },
        60_000 - (Date.now() % 60_000) + 50,
      );
    };
    schedule();
    return () => {
      window.clearTimeout(timer);
    };
  }, [signs, sheet, invalidate]);

  return (
    <group ref={groupRef}>
      {groups.map(({ wall, geometry }) => {
        const mesh = (
          <mesh key={wall ?? 'standing'} geometry={geometry}>
            {children(sheet.texture)}
          </mesh>
        );
        return wall ? (
          <ViewedFrom key={wall} side={OPPOSITE[wall]}>
            {mesh}
          </ViewedFrom>
        ) : (
          mesh
        );
      })}
    </group>
  );
}

/** Lettering, clock faces, screens and boards, drawn in the browser. */
export function Signs({ scale }: { scale: number }) {
  const [{ name, company }] = usePreference('brand');
  const names = { office: name, company };
  const key = `${scale}-${name}-${company}`;
  return (
    <>
      <SignSheet key={`lit-${key}`} signs={LIT} scale={scale} {...names}>
        {(texture) => <meshBasicMaterial map={texture} />}
      </SignSheet>
      <SignSheet
        key={`printed-${scale}`}
        signs={PRINTED}
        scale={scale}
        {...names}
      >
        {(texture) => <meshLambertMaterial map={texture} transparent />}
      </SignSheet>
    </>
  );
}
