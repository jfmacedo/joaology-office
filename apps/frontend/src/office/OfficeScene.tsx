import { Boxes } from './Boxes.tsx';
import { OFFICE_DEPTH, OFFICE_WIDTH } from './layout.ts';
import { floorBoxes, wallBoxes } from './officeBoxes.ts';

const FLOOR = floorBoxes();
const WALLS = wallBoxes();

/** The empty building: floors, walls, entrances and marked routes. */
export function OfficeScene() {
  return (
    <>
      <color attach="background" args={['#e9e2d8']} />
      <hemisphereLight args={['#ffffff', '#cfc4b6', 1.9]} />
      <directionalLight
        castShadow
        intensity={1.5}
        position={[-18, 36, 12]}
        shadow-mapSize={[2048, 2048]}
        shadow-normalBias={0.03}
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
        <Boxes boxes={WALLS.solid} castShadow receiveShadow>
          <meshLambertMaterial />
        </Boxes>
        <Boxes boxes={WALLS.glass}>
          <meshLambertMaterial transparent opacity={0.28} depthWrite={false} />
        </Boxes>
      </group>
    </>
  );
}
