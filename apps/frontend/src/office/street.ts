/** Size of the street picture in metres. It repeats sideways. */
export const STREET = { width: 16, height: 2.5, pixels: 128 } as const;

const BRICKS = ['#b98468', '#a8705a', '#c39a7c'];
const DOORS = ['#2f6b52', '#b8433c', '#2f5f96', '#d3a233'];

/** Repeatable variation, so the picture is always the same. */
const vary = (seed: number) => {
  const value = Math.sin(seed * 12.9898) * 43758.5453;
  return value - Math.floor(value);
};

/** A brick terrace in the style of Dublin's Georgian streets. */
function terrace(c: CanvasRenderingContext2D, x: number, houses: number) {
  for (let i = 0; i < houses; i++) {
    const left = x + i * 0.86;
    c.fillStyle = BRICKS[i % BRICKS.length]!;
    c.fillRect(left, 0.42, 0.85, 2.08);
    c.fillStyle = '#e9ddcb';
    c.fillRect(left, 0.4, 0.86, 0.05);
    c.fillStyle = '#8b5a47';
    c.fillRect(left + 0.1, 0.24, 0.2, 0.17);
    for (let floor = 0; floor < 3; floor++) {
      const height = [0.24, 0.34, 0.36][floor]!;
      const y = [0.55, 0.9, 1.36][floor]!;
      for (const offset of [0.14, 0.5]) {
        c.fillStyle = '#f3ece0';
        c.fillRect(left + offset - 0.02, y - 0.02, 0.24, height + 0.04);
        c.fillStyle =
          vary(i * 7 + floor + offset) > 0.7 ? '#ffe2a6' : '#7f9db0';
        c.fillRect(left + offset, y, 0.2, height);
        c.fillStyle = '#f3ece0';
        c.fillRect(left + offset + 0.09, y, 0.02, height);
        c.fillRect(left + offset, y + height / 2, 0.2, 0.02);
      }
    }
    // Arched doorway in a bright colour.
    c.fillStyle = '#f3ece0';
    c.beginPath();
    c.arc(left + 0.24, 1.95, 0.15, Math.PI, 0);
    c.rect(left + 0.09, 1.95, 0.3, 0.55);
    c.fill();
    c.fillStyle = DOORS[i % DOORS.length]!;
    c.fillRect(left + 0.15, 1.95, 0.18, 0.55);
  }
}

/** A modern office block with rows of glass. */
function office(
  c: CanvasRenderingContext2D,
  x: number,
  width: number,
  top: number,
  wall: string,
  glass: readonly string[],
) {
  c.fillStyle = wall;
  c.fillRect(x, top, width, 2.5 - top);
  for (let y = top + 0.12, row = 0; y < 2.4; y += 0.34, row++) {
    for (let i = 0; i < Math.floor(width / 0.24); i++) {
      c.fillStyle =
        glass[Math.floor(vary(x + i * 3 + row * 17) * glass.length)]!;
      c.fillRect(x + 0.05 + i * 0.24, y, 0.2, 0.22);
    }
  }
}

function tree(c: CanvasRenderingContext2D, x: number, size: number) {
  c.fillStyle = '#6d5140';
  c.fillRect(x - 0.03, 2.5 - size * 0.7, 0.06, size * 0.7);
  for (let i = 0; i < 90; i++) {
    const angle = vary(x * 31 + i) * Math.PI * 2;
    const reach = Math.sqrt(vary(x * 17 + i * 3)) * size * 0.42;
    const height = Math.sin(angle) * reach;
    c.fillStyle = ['#5d8a45', '#79a552', '#96bb62', '#4b7540'][
      Math.min(3, Math.floor((height / size + 0.42) * 3 + vary(i) * 1.4))
    ]!;
    c.beginPath();
    c.arc(
      x + Math.cos(angle) * reach,
      2.5 - size * 0.85 + height,
      size * (0.07 + vary(i * 5) * 0.06),
      0,
      Math.PI * 2,
    );
    c.fill();
  }
}

/** An imagined Dublin street: brick terraces, new offices and trees. */
export function drawStreet(c: CanvasRenderingContext2D) {
  const sky = c.createLinearGradient(0, 0, 0, 2.5);
  sky.addColorStop(0, '#b9d6e6');
  sky.addColorStop(1, '#eef1ea');
  c.fillStyle = sky;
  c.fillRect(0, 0, 16, 2.5);
  const cool = ['#8fb2c4', '#a9c6d3', '#7b9fb4', '#c5dae2'];
  const warm = ['#90a9b3', '#b2c4c8', '#f2d9a0', '#7f98a5'];
  office(c, 0, 3.4, 0.15, '#e3e0d8', cool);
  terrace(c, 3.5, 4);
  office(c, 7.05, 2.6, 0.02, '#cfd6d8', cool);
  office(c, 9.7, 1.9, 0.5, '#d8c8b2', warm);
  terrace(c, 11.7, 3);
  office(c, 14.35, 1.65, 0.25, '#dcd9d2', warm);
  // Distance softens the buildings.
  c.fillStyle = '#e8f0f238';
  c.fillRect(0, 0, 16, 2.5);
  for (const [x, size] of [
    [0.9, 1.7],
    [2.6, 1.35],
    [4.9, 1.25],
    [6.9, 1.75],
    [8.6, 1.3],
    [10.4, 1.65],
    [12.3, 1.2],
    [14.1, 1.7],
    [15.2, 1.3],
  ] as const) {
    tree(c, x, size);
  }
  c.fillStyle = '#5f8b4c';
  for (let x = 0; x < 16; x += 0.16) {
    c.beginPath();
    c.arc(x + 0.08, 2.47, 0.13 + vary(x) * 0.05, 0, Math.PI * 2);
    c.fill();
  }
  // Faint light streaks suggest glass.
  c.fillStyle = '#ffffff1c';
  for (let x = 0.4; x < 15; x += 2.9) {
    c.beginPath();
    c.moveTo(x + 0.9, 0);
    c.lineTo(x + 1.3, 0);
    c.lineTo(x + 0.4, 2.5);
    c.lineTo(x, 2.5);
    c.fill();
  }
}
