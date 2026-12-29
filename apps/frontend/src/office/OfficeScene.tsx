/** Temporary shapes for checking the camera. The office layout comes later. */
const BLOCKS = [
  { position: [-5, 1, -4], size: [4, 2, 2], color: '#b9814f' },
  { position: [5, 1.5, -5], size: [2, 3, 2], color: '#4f7a68' },
  { position: [4, 0.5, 5], size: [5, 1, 3], color: '#c9a35b' },
] as const;

export function OfficeScene() {
  return (
    <>
      <color attach="background" args={['#e9e2d8']} />
      <hemisphereLight args={['#ffffff', '#a08c74', 1.6]} />
      <directionalLight
        castShadow
        intensity={2.2}
        position={[-12, 24, 8]}
        shadow-mapSize={[1024, 1024]}
      >
        <orthographicCamera
          attach="shadow-camera"
          args={[-18, 18, 18, -18, 1, 60]}
        />
      </directionalLight>
      <mesh position={[0, -0.25, 0]} receiveShadow>
        <boxGeometry args={[20, 0.5, 20]} />
        <meshStandardMaterial color="#d8c3a5" />
      </mesh>
      {BLOCKS.map(({ position, size, color }) => (
        <mesh key={color} position={position} castShadow receiveShadow>
          <boxGeometry args={[...size]} />
          <meshStandardMaterial color={color} />
        </mesh>
      ))}
    </>
  );
}
