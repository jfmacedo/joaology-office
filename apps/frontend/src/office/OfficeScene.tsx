import { Boxes } from './Boxes.tsx';
import { Furniture } from './furniture/Furniture.tsx';
import { PLACEMENTS } from './furniture/placements.ts';
import { Signs } from './furniture/Signs.tsx';
import { OFFICE_DEPTH, OFFICE_WIDTH, type Side } from './layout.ts';
import {
  floorBoxes,
  glassBoxes,
  guideBoxes,
  wallBoxes,
} from './officeBoxes.ts';
import { ViewedFrom } from './ViewedFrom.tsx';
import { Views } from './Views.tsx';
import { OPPOSITE } from './walls.ts';

const SIDES: readonly Side[] = ['north', 'south', 'east', 'west'];
const FLOOR = floorBoxes();
const FRONTS = glassBoxes();
const GUIDES = guideBoxes();
const SHELL = SIDES.map((side) => ({
  side,
  boxes: wallBoxes(side),
}));
const STANDING = PLACEMENTS.filter(({ wall }) => !wall);
const MOUNTED = SIDES.map((wall) => ({
  wall,
  items: PLACEMENTS.filter((placement) => placement.wall === wall),
})).filter(({ items }) => items.length > 0);

/** The building and its furniture. Navigation guides are optional. */
export function OfficeScene({ showGuides }: { showGuides: boolean }) {
  return (
    <>
      <color attach="background" args={['#e9e2d8']} />
      <hemisphereLight args={['#fff8ee', '#c9b8a4', 1.95]} />
      <directionalLight
        castShadow
        color="#fff1dc"
        intensity={1.45}
        position={[-17, 34, 20]}
        shadow-mapSize={[2048, 2048]}
        shadow-normalBias={0.05}
        shadow-bias={-0.0008}
        shadow-radius={3.5}
        shadow-intensity={0.72}
      >
        <orthographicCamera
          attach="shadow-camera"
          args={[-28, 28, 28, -28, 1, 90]}
        />
      </directionalLight>
      {/* Moves the plan's north-west origin so the office is centred. */}
      <group position={[-OFFICE_WIDTH / 2, 0, -OFFICE_DEPTH / 2]}>
        <Boxes boxes={FLOOR} receiveShadow>
          <meshLambertMaterial />
        </Boxes>
        {showGuides && (
          <Boxes boxes={GUIDES} receiveShadow>
            <meshLambertMaterial />
          </Boxes>
        )}
        <Furniture placements={STANDING} />
        <Signs />
        <Views />
        {MOUNTED.map(({ wall, items }) => (
          // Decoration is seen from inside the room, facing its wall.
          <ViewedFrom key={wall} side={OPPOSITE[wall]}>
            <Furniture placements={items} />
          </ViewedFrom>
        ))}
        {SHELL.map(({ side, boxes }) => (
          <ViewedFrom key={side} side={side}>
            <Boxes boxes={boxes} castShadow receiveShadow>
              <meshLambertMaterial />
            </Boxes>
          </ViewedFrom>
        ))}
        <Boxes boxes={FRONTS.frames} castShadow receiveShadow>
          <meshLambertMaterial />
        </Boxes>
        <Boxes boxes={FRONTS.glass} renderOrder={2}>
          <meshLambertMaterial transparent opacity={0.16} depthWrite={false} />
        </Boxes>
      </group>
    </>
  );
}
