import { LAND_CELLS, MAP_COLUMNS, MAP_ROWS } from './worldMap.ts';

// Pictures for screens and boards. All content is invented for demonstration
// and says so. Everything is drawn in metres, from the top left corner.

type Context = CanvasRenderingContext2D;
type Size = readonly [width: number, height: number];

const FONT = 'system-ui, sans-serif';

/** Screens and boards with their visible size. */
export const DISPLAY_SIZES = {
  'presentation-screen': [3.4, 1.65],
  'security-wall': [3.8, 1.4],
  'finance-dashboard': [3.4, 1.5],
  'development-dashboard': [3.1, 1.35],
  'sprint-board': [3.3, 1.3],
  'architecture-board': [2.4, 1.2],
  'methodology-board': [3.6, 1.3],
  'knowledge-board': [2.6, 1.2],
  'operations-dashboard': [1.8, 1.2],
  'calendar-board': [1.8, 1.2],
  'task-board': [3, 1.3],
  'planning-board': [2.6, 1.2],
  'digital-whiteboard': [2.88, 1.28],
  'dublin-panorama': [2.05, 0.86],
  'mobile-display': [1.8, 1.05],
  'mobile-whiteboard': [1.6, 1.05],
} as const satisfies Record<string, Size>;

export type DisplayId = keyof typeof DISPLAY_SIZES;

interface TextStyle {
  size?: number;
  color?: string;
  weight?: number;
  align?: CanvasTextAlign;
  width?: number;
}

function text(
  c: Context,
  value: string,
  x: number,
  y: number,
  {
    size = 0.08,
    color = '#ffffff',
    weight = 600,
    align = 'left',
    width,
  }: TextStyle = {},
) {
  c.fillStyle = color;
  c.font = `${weight} ${size}px ${FONT}`;
  c.textAlign = align;
  c.textBaseline = 'middle';
  c.fillText(value, x, y, width);
}

function panel(
  c: Context,
  x: number,
  y: number,
  width: number,
  height: number,
  fill: string,
  border?: string,
  radius = 0.035,
) {
  c.beginPath();
  c.roundRect(x, y, width, height, radius);
  c.fillStyle = fill;
  c.fill();
  if (border) {
    c.strokeStyle = border;
    c.lineWidth = 0.01;
    c.stroke();
  }
}

function backdrop(c: Context, [width, height]: Size, from: string, to: string) {
  const fill = c.createLinearGradient(0, 0, width, height);
  fill.addColorStop(0, from);
  fill.addColorStop(1, to);
  c.fillStyle = fill;
  c.fillRect(0, 0, width, height);
}

function line(
  c: Context,
  points: readonly (readonly [number, number])[],
  color: string,
  width = 0.014,
) {
  c.beginPath();
  points.forEach(([x, y], i) => {
    if (i === 0) c.moveTo(x, y);
    else c.lineTo(x, y);
  });
  c.strokeStyle = color;
  c.lineWidth = width;
  c.lineJoin = 'round';
  c.stroke();
}

function dot(c: Context, x: number, y: number, radius: number, color: string) {
  c.beginPath();
  c.arc(x, y, radius, 0, Math.PI * 2);
  c.fillStyle = color;
  c.fill();
}

function bars(
  c: Context,
  x: number,
  bottom: number,
  step: number,
  heights: readonly number[],
  colors: readonly string[],
) {
  heights.forEach((height, i) => {
    c.fillStyle = colors[i % colors.length]!;
    c.fillRect(x + i * step, bottom - height, step * 0.62, height);
  });
}

/** Marks invented content, so nobody mistakes it for real data. */
function demoTag(c: Context, x: number, y: number, dark = false) {
  const label = 'DEMO · SYNTHETIC DATA';
  c.font = `700 0.055px ${FONT}`;
  const width = c.measureText(label).width + 0.08;
  panel(c, x - width, y - 0.05, width, 0.1, dark ? '#2e3137' : '#ffd36b');
  text(c, label, x - 0.04, y + 0.002, {
    size: 0.055,
    color: dark ? '#ffffff' : '#2b2411',
    weight: 700,
    align: 'right',
  });
}

function logo(
  c: Context,
  company: string,
  x: number,
  y: number,
  size: number,
  width: number,
) {
  const color = '#ffffff';
  [0.45, 0.7, 1, 0.8].forEach((share, i) => {
    panel(
      c,
      x + i * size * 0.26,
      y - size * share,
      size * 0.16,
      size * share,
      color,
      undefined,
      size * 0.05,
    );
  });
  const start = x + size * 1.2;
  text(c, company, start, y - size * 0.4, {
    size: size * 0.75,
    color,
    // Longer names get narrower letters.
    width: width - start - x,
  });
}

function worldDots(
  c: Context,
  x: number,
  y: number,
  width: number,
  height: number,
  color: string,
) {
  const step = width / MAP_COLUMNS;
  c.fillStyle = color;
  for (const { column, row } of LAND_CELLS) {
    c.beginPath();
    c.arc(
      x + (column + 0.5) * step,
      y + ((row + 0.5) * height) / MAP_ROWS,
      step * 0.44,
      0,
      Math.PI * 2,
    );
    c.fill();
  }
}

/** Unreadable lines that look like a log. */
function logLines(
  c: Context,
  x: number,
  y: number,
  width: number,
  count: number,
) {
  for (let i = 0; i < count; i++) {
    const length = width * (0.35 + ((i * 7) % 5) * 0.12);
    c.fillStyle = i % 6 === 2 ? '#e06a72' : i % 3 === 0 ? '#58dcf0' : '#4f86c9';
    c.fillRect(x, y + i * 0.055, length * 0.3, 0.022);
    c.fillStyle = '#7fa8dc';
    c.fillRect(x + length * 0.36, y + i * 0.055, length * 0.64, 0.022);
  }
}

const NOTES = ['#ffd766', '#8ec5ff', '#ff9fb8', '#8fdcae', '#c9b0ff'];

/** Blank sticky notes in rows of a given length. */
function notes(
  c: Context,
  x: number,
  y: number,
  count: number,
  perRow: number,
  seed: number,
  size = 0.16,
) {
  for (let i = 0; i < count; i++) {
    const left = x + (i % perRow) * size * 1.2;
    const top = y + Math.floor(i / perRow) * size * 1.2;
    c.fillStyle = NOTES[(i + seed) % NOTES.length]!;
    c.fillRect(left, top, size, size);
    c.fillStyle = '#00000030';
    c.fillRect(left + size * 0.15, top + size * 0.3, size * 0.7, size * 0.09);
    c.fillRect(left + size * 0.15, top + size * 0.55, size * 0.5, size * 0.09);
  }
}

function columns(
  c: Context,
  [width, height]: Size,
  titles: readonly string[],
  color: string,
) {
  const step = (width - 0.16) / titles.length;
  titles.forEach((title, i) => {
    panel(
      c,
      0.08 + i * step + 0.02,
      0.3,
      step - 0.04,
      height - 0.42,
      '#0000000a',
    );
    text(c, title, 0.08 + (i + 0.5) * step, 0.38, {
      size: 0.085,
      color,
      align: 'center',
      width: step - 0.1,
    });
  });
  return step;
}

const INK = '#2f3340';

export const DISPLAY_DRAWINGS: Record<
  DisplayId,
  (context: Context, size: Size, company: string) => void
> = {
  'presentation-screen': (c, size, company) => {
    backdrop(c, size, '#2a1238', '#6b2f86');
    const shine = c.createRadialGradient(2.9, 0.4, 0.05, 2.9, 0.4, 1.6);
    shine.addColorStop(0, '#b06ad070');
    shine.addColorStop(1, '#b06ad000');
    c.fillStyle = shine;
    c.fillRect(0, 0, ...size);
    logo(c, company, 0.28, 0.44, 0.2, size[0]);
    text(c, 'Boardroom', 0.28, 0.83, { size: 0.32, weight: 700 });
    text(c, 'Sample presentation slide', 0.28, 1.12, {
      size: 0.13,
      color: '#e6cdf2',
      weight: 500,
    });
    demoTag(c, 3.28, 1.52);
  },
  'security-wall': (c, size) => {
    backdrop(c, size, '#071427', '#0b2038');
    const border = '#1f6fae';
    panel(c, 0.04, 0.04, 0.62, 1.32, '#0a1b31', border);
    panel(c, 0.7, 0.04, 1.72, 1.32, '#0a1b31', border);
    panel(c, 2.46, 0.04, 0.64, 0.8, '#0a1b31', border);
    panel(c, 2.46, 0.88, 0.64, 0.48, '#0a1b31', border);
    panel(c, 3.14, 0.04, 0.62, 1.32, '#0a1b31', border);
    text(c, 'EVENT LOG', 0.09, 0.12, { size: 0.06, color: '#9fdcff' });
    logLines(c, 0.09, 0.2, 0.52, 20);
    text(c, 'WORLD VIEW', 0.76, 0.12, { size: 0.06, color: '#9fdcff' });
    worldDots(c, 0.76, 0.24, 1.6, 0.86, '#38cfe6');
    const spots = [
      [1.55, 0.44],
      [1.15, 0.52],
      [1.28, 0.88],
      [2.1, 0.55],
    ] as const;
    spots.slice(1).forEach(([x, y]) => {
      c.beginPath();
      c.moveTo(...spots[0]);
      c.quadraticCurveTo((x + 1.55) / 2, 0.22, x, y);
      c.strokeStyle = '#a5f1ff';
      c.lineWidth = 0.008;
      c.stroke();
    });
    spots.forEach(([x, y], i) => {
      dot(c, x, y, 0.026, i === 2 ? '#ff5f68' : '#ffffff');
    });
    demoTag(c, 2.36, 1.27);
    text(c, 'NETWORK', 2.51, 0.12, { size: 0.06, color: '#9fdcff' });
    const nodes = [
      [2.78, 0.26],
      [2.6, 0.46],
      [2.96, 0.46],
      [2.55, 0.7],
      [2.78, 0.7],
      [3.0, 0.7],
    ] as const;
    for (const [from, to] of [
      [0, 1],
      [0, 2],
      [1, 3],
      [1, 4],
      [2, 4],
      [2, 5],
    ] as const) {
      line(c, [nodes[from], nodes[to]], '#3f9dff', 0.01);
    }
    nodes.forEach(([x, y], i) => {
      panel(
        c,
        x - 0.05,
        y - 0.035,
        0.1,
        0.07,
        i === 4 ? '#c9434f' : '#1c6fb5',
        '#8fd2ff',
        0.015,
      );
    });
    bars(
      c,
      2.52,
      1.3,
      0.066,
      [0.12, 0.2, 0.16, 0.28, 0.22, 0.31, 0.18, 0.25],
      ['#38cfe6', '#3f9dff'],
    );
    text(c, 'CHECKS', 3.19, 0.12, { size: 0.06, color: '#9fdcff' });
    for (let i = 0; i < 6; i++) {
      dot(c, 3.23, 0.24 + i * 0.09, 0.02, i === 3 ? '#e0a03f' : '#4fd08a');
      c.fillStyle = '#7fa8dc';
      c.fillRect(3.29, 0.23 + i * 0.09, 0.22 + ((i * 3) % 4) * 0.05, 0.024);
    }
    line(
      c,
      [0.9, 1.05, 0.95, 1.18, 1.0, 1.22, 1.1].map(
        (y, i) => [3.2 + i * 0.083, y] as const,
      ),
      '#ff6f78',
    );
    line(
      c,
      [1.15, 1.1, 1.2, 1.08, 1.17, 1.02, 1.05].map(
        (y, i) => [3.2 + i * 0.083, y] as const,
      ),
      '#38cfe6',
    );
  },
  'finance-dashboard': (c, size) => {
    backdrop(c, size, '#082923', '#0d3a30');
    bars(c, 0.12, 0.22, 0.055, [0.06, 0.1, 0.14], ['#5fe39a']);
    text(c, 'Finance Control', 0.33, 0.16, { size: 0.15, weight: 700 });
    demoTag(c, 3.3, 0.16);
    const border = '#2c6f59';
    for (const [y, title, amount, change, color] of [
      [0.32, 'Sample revenue', '€ 100,000', '▲ example', '#5fe39a'],
      [0.88, 'Sample expenses', '€ 60,000', '▼ example', '#ffb36b'],
    ] as const) {
      panel(c, 0.1, y, 0.86, 0.5, '#0e3b31', border);
      text(c, title, 0.17, y + 0.11, { size: 0.075, color: '#bfe3d2' });
      text(c, amount, 0.17, y + 0.26, { size: 0.14, weight: 700 });
      text(c, change, 0.17, y + 0.4, { size: 0.065, color });
    }
    panel(c, 1.02, 0.32, 1.02, 0.6, '#0b322a', border);
    bars(
      c,
      1.1,
      0.86,
      0.11,
      [0.16, 0.24, 0.2, 0.32, 0.28, 0.4, 0.34, 0.46],
      ['#35b577', '#6fe3a0'],
    );
    panel(c, 1.02, 0.97, 1.02, 0.41, '#0b322a', border);
    const trend = [1.28, 1.2, 1.24, 1.12, 1.16, 1.05].map(
      (y, i) => [1.12 + i * 0.165, y] as const,
    );
    line(c, trend, '#e0bd62');
    trend.forEach(([x, y]) => dot(c, x, y, 0.02, '#f4dc9a'));
    panel(c, 2.1, 0.32, 1.2, 1.06, '#0b322a', border);
    const budget = [
      ['Product', 0.4, '#5fe39a'],
      ['People', 0.25, '#2f9e6b'],
      ['Tools', 0.2, '#e0bd62'],
      ['Other', 0.15, '#9cc7b4'],
    ] as const;
    let start = -Math.PI / 2;
    budget.forEach(([name, share, color], i) => {
      const end = start + share * Math.PI * 2;
      c.beginPath();
      c.arc(2.46, 0.86, 0.22, start, end);
      c.strokeStyle = color;
      c.lineWidth = 0.09;
      c.stroke();
      start = end;
      panel(c, 2.84, 0.62 + i * 0.14, 0.06, 0.06, color, undefined, 0.01);
      text(c, name, 2.94, 0.652 + i * 0.14, { size: 0.07, color: '#d9efe4' });
    });
    text(c, 'Example budget', 2.2, 0.44, { size: 0.085 });
  },
  'development-dashboard': (c, size) => {
    backdrop(c, size, '#161238', '#2a1f63');
    text(c, 'Development', 0.14, 0.2, { size: 0.18, weight: 700 });
    demoTag(c, 3.0, 0.18);
    for (const [i, [name, state, color]] of [
      ['Sample project A', 'In progress', '#35a77c'],
      ['Sample project B', 'In review', '#d59a35'],
      ['Sample project C', 'Planned', '#7e62d9'],
      ['Sample project D', 'Done', '#3f86d6'],
    ].entries()) {
      const y = 0.4 + i * 0.23;
      panel(c, 0.12, y, 1.85, 0.19, '#ffffff12');
      text(c, name!, 0.2, y + 0.1, { size: 0.09, weight: 500 });
      panel(c, 1.33, y + 0.035, 0.56, 0.12, color!, undefined, 0.06);
      text(c, state!, 1.61, y + 0.098, { size: 0.065, align: 'center' });
    }
    panel(c, 2.08, 0.4, 0.92, 0.82, '#ffffff10');
    bars(
      c,
      2.16,
      1.14,
      0.13,
      [0.25, 0.4, 0.34, 0.52, 0.46, 0.62],
      ['#7f8cff', '#4fc3f0', '#b58cff'],
    );
  },
  'sprint-board': (c, size) => {
    c.fillStyle = '#fbfaf7';
    c.fillRect(0, 0, ...size);
    text(c, 'Sprint Board', 0.12, 0.16, {
      size: 0.16,
      color: INK,
      weight: 700,
    });
    demoTag(c, 3.2, 0.16, true);
    const step = columns(
      c,
      size,
      ['To Do', 'In Progress', 'Review', 'Done'],
      INK,
    );
    [4, 3, 2, 5].forEach((count, i) => {
      notes(c, 0.16 + i * step, 0.5, count, 3, i, 0.18);
    });
  },
  'architecture-board': (c, size) => {
    c.fillStyle = '#f4f1fb';
    c.fillRect(0, 0, ...size);
    text(c, 'Software architecture', 0.1, 0.14, {
      size: 0.12,
      color: INK,
      weight: 700,
    });
    const node = (x: number, y: number, label: string, color: string) => {
      panel(c, x - 0.26, y - 0.09, 0.52, 0.18, color);
      text(c, label, x, y, { size: 0.075, align: 'center', width: 0.46 });
    };
    line(
      c,
      [
        [1.2, 0.38],
        [1.2, 0.68],
      ],
      '#8a83a6',
    );
    line(
      c,
      [
        [0.45, 0.98],
        [0.45, 0.68],
        [1.95, 0.68],
        [1.95, 0.98],
      ],
      '#8a83a6',
    );
    line(
      c,
      [
        [1.2, 0.68],
        [1.2, 0.98],
      ],
      '#8a83a6',
    );
    node(1.2, 0.36, 'Interface', '#6a4fc0');
    node(1.2, 0.68, 'Local API', '#3f6fce');
    node(0.45, 1.0, 'Storage', '#2c8f86');
    node(1.2, 1.0, 'Queue', '#c0763a');
    node(1.95, 1.0, 'Gateway', '#a33f62');
  },
  'methodology-board': (c, size) => {
    c.fillStyle = '#fbfaf6';
    c.fillRect(0, 0, ...size);
    c.strokeStyle = '#0f8f8c';
    c.lineWidth = 0.022;
    c.beginPath();
    c.arc(0.17, 0.14, 0.05, 0, Math.PI * 2);
    c.moveTo(0.21, 0.18);
    c.lineTo(0.26, 0.23);
    c.stroke();
    text(c, 'Research Lab', 0.32, 0.16, {
      size: 0.15,
      color: INK,
      weight: 700,
    });
    demoTag(c, 3.5, 0.16, true);
    const step = columns(
      c,
      size,
      ['Research Questions', 'Hypotheses', 'Methodology', 'Results'],
      INK,
    );
    for (const [column, color] of [
      [0, '#efd3e6'],
      [1, '#cfe2f7'],
    ] as const) {
      const x = 0.17 + column * step;
      panel(c, x, 0.48, step - 0.18, 0.4, color);
      for (const y of [0.58, 0.76]) {
        text(c, '?', x + 0.05, y, { size: 0.11, color: '#6d5b86' });
        c.fillStyle = '#6d5b8670';
        c.fillRect(x + 0.16, y - 0.015, step - 0.42, 0.025);
      }
      notes(c, x, 0.95, 4, 4, column, 0.14);
    }
    const x = 0.08 + 2.5 * step;
    line(
      c,
      [
        [x, 0.55],
        [x, 0.7],
      ],
      '#7c91a6',
    );
    line(
      c,
      [
        [x - 0.25, 0.86],
        [x - 0.25, 0.7],
        [x + 0.25, 0.7],
        [x + 0.25, 0.86],
      ],
      '#7c91a6',
    );
    for (const [nx, ny, color] of [
      [0, 0.52, '#0f8f8c'],
      [-0.25, 0.84, '#7fb6d9'],
      [0.25, 0.84, '#e0a94f'],
    ] as const) {
      panel(c, x + nx - 0.12, ny - 0.05, 0.24, 0.12, color);
    }
    notes(c, x - 0.28, 0.98, 3, 3, 3, 0.14);
    bars(
      c,
      0.2 + 3 * step,
      0.9,
      0.09,
      [0.12, 0.2, 0.17, 0.28, 0.36],
      ['#3f86d6', '#5fb3e8'],
    );
    dot(c, 0.08 + 3.62 * step + 0.08, 1.02, 0.11, '#0f8f8c');
    c.beginPath();
    c.moveTo(0.08 + 3.62 * step + 0.08, 1.02);
    c.arc(0.08 + 3.62 * step + 0.08, 1.02, 0.11, -1.4, 0.6);
    c.fillStyle = '#e0a94f';
    c.fill();
  },
  'knowledge-board': (c, size) => {
    backdrop(c, size, '#0d3b3c', '#125a57');
    text(c, 'Knowledge map', 0.12, 0.15, { size: 0.12, weight: 700 });
    demoTag(c, 2.5, 1.09);
    const topics = [
      [1.3, 0.62, 0.15, '#f0c566'],
      [0.6, 0.45, 0.1, '#6fd6c9'],
      [0.45, 0.86, 0.08, '#9be0a8'],
      [0.95, 0.95, 0.09, '#6fb6e8'],
      [1.75, 0.35, 0.08, '#e99aa8'],
      [2.1, 0.66, 0.11, '#6fd6c9'],
      [1.7, 0.95, 0.07, '#c7b2f2'],
      [2.35, 0.32, 0.06, '#9be0a8'],
    ] as const;
    for (const [from, to] of [
      [0, 1],
      [1, 2],
      [0, 3],
      [0, 4],
      [0, 5],
      [5, 6],
      [5, 7],
      [2, 3],
      [4, 7],
    ] as const) {
      line(
        c,
        [
          [topics[from][0], topics[from][1]],
          [topics[to][0], topics[to][1]],
        ],
        '#cfeeea80',
        0.01,
      );
    }
    topics.forEach(([x, y, radius, color]) => dot(c, x, y, radius, color));
  },
  'operations-dashboard': (c, size) => {
    backdrop(c, size, '#0f2850', '#1c4685');
    text(c, 'Operations', 0.1, 0.13, { size: 0.12, weight: 700 });
    demoTag(c, 1.74, 1.11);
    [
      ['Plan', '#5fa4ff'],
      ['Prepare', '#ffd36b'],
      ['Deliver', '#64d1a5'],
    ].forEach(([name, color], i) => {
      panel(c, 0.08 + i * 0.56, 0.25, 0.52, 0.22, '#ffffff18');
      dot(c, 0.17 + i * 0.56, 0.36, 0.03, color!);
      text(c, name!, 0.23 + i * 0.56, 0.36, { size: 0.075, width: 0.34 });
    });
    [
      [0.1, 0.7, '#5fa4ff'],
      [0.4, 0.75, '#64d1a5'],
      [0.7, 0.55, '#ffd36b'],
      [0.95, 0.65, '#c9a4ff'],
    ].forEach(([x, width, color], i) => {
      panel(
        c,
        x as number,
        0.56 + i * 0.115,
        width as number,
        0.075,
        color as string,
      );
    });
  },
  'calendar-board': (c, size) => {
    c.fillStyle = '#fbfbfc';
    c.fillRect(0, 0, ...size);
    c.fillStyle = '#3a72cc';
    c.fillRect(0, 0, 1.8, 0.24);
    text(c, 'Schedule', 0.1, 0.125, { size: 0.12, weight: 700 });
    text(c, 'example week', 1.7, 0.125, {
      size: 0.07,
      align: 'right',
      color: '#dbe8ff',
    });
    ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'].forEach((day, i) => {
      text(c, day, 0.22 + i * 0.34, 0.33, {
        size: 0.075,
        color: INK,
        align: 'center',
      });
      for (let hour = 0; hour < 4; hour++) {
        panel(c, 0.07 + i * 0.34, 0.41 + hour * 0.19, 0.31, 0.16, '#eef1f6');
        if ((i * 3 + hour * 2) % 5 < 2) {
          panel(
            c,
            0.09 + i * 0.34,
            0.43 + hour * 0.19,
            0.27,
            0.12,
            NOTES[(i + hour) % 5]!,
          );
        }
      }
    });
  },
  'task-board': (c, size) => {
    c.fillStyle = '#f6f8fb';
    c.fillRect(0, 0, ...size);
    text(c, 'Task organisation', 0.12, 0.16, {
      size: 0.15,
      color: INK,
      weight: 700,
    });
    demoTag(c, 2.9, 0.16, true);
    const step = columns(
      c,
      size,
      ['Inbox', 'This week', 'Waiting', 'Completed'],
      INK,
    );
    [5, 4, 2, 6].forEach((count, i) => {
      notes(c, 0.14 + i * step, 0.5, count, 3, i + 1, 0.17);
    });
  },
  'planning-board': (c, size) => {
    c.fillStyle = '#fbfaf2';
    c.fillRect(0, 0, ...size);
    text(c, 'Learning plan', 0.12, 0.16, {
      size: 0.14,
      color: '#3f5220',
      weight: 700,
    });
    demoTag(c, 2.5, 0.16, true);
    ['Explore', 'Practise', 'Review'].forEach((name, i) => {
      const y = 0.34 + i * 0.27;
      panel(c, 0.1, y, 0.55, 0.21, ['#8fa84c', '#c9a13b', '#5f9c86'][i]!);
      text(c, name, 0.375, y + 0.108, { size: 0.085, align: 'center' });
      for (let week = 0; week < 6; week++) {
        panel(c, 0.72 + week * 0.3, y, 0.27, 0.21, '#e9ead8');
        if ((week + i * 2) % 3 !== 2) {
          panel(
            c,
            0.75 + week * 0.3,
            y + 0.04,
            0.21,
            0.13,
            NOTES[(week + i) % 5]!,
          );
        }
      }
    });
  },
  'digital-whiteboard': (c, size) => {
    c.fillStyle = '#fdfefb';
    c.fillRect(0, 0, ...size);
    c.fillStyle = '#e6edd3';
    c.fillRect(0, 0, 0.16, 1.28);
    ['#c9473f', '#3b6fb5', '#6c8a24', '#dcae3c'].forEach((color, i) => {
      dot(c, 0.08, 0.2 + i * 0.16, 0.04, color);
    });
    text(c, 'Ideas map', 0.28, 0.14, {
      size: 0.12,
      color: '#3f5220',
      weight: 700,
    });
    for (const [x, y, color, label] of [
      [0.75, 0.42, '#dcae3c', 'Questions'],
      [0.75, 1.0, '#3b6fb5', 'Examples'],
      [2.35, 0.36, '#c9473f', 'Practice'],
      [2.35, 0.98, '#2a9d98', 'Feedback'],
    ] as const) {
      c.strokeStyle = color;
      c.lineWidth = 0.018;
      c.beginPath();
      c.moveTo(1.55, 0.7);
      c.quadraticCurveTo((1.55 + x) / 2, y, x, y);
      c.stroke();
      panel(c, x - 0.29, y - 0.12, 0.58, 0.24, '#ffffff', color, 0.06);
      text(c, label, x, y, { size: 0.09, color: INK, align: 'center' });
    }
    dot(c, 1.55, 0.7, 0.21, '#7c982e');
    text(c, 'Topic', 1.55, 0.7, { size: 0.11, align: 'center' });
  },
  'dublin-panorama': (c, [width, height]) => {
    // An imagined evening view of the Liffey, drawn for this project.
    c.fillStyle = '#f3ead8';
    c.fillRect(0, 0, width, height);
    c.save();
    c.beginPath();
    c.rect(0.12, 0.11, width - 0.24, height - 0.22);
    c.clip();
    const sky = c.createLinearGradient(0, 0.1, 0, 0.58);
    sky.addColorStop(0, '#8f6a72');
    sky.addColorStop(0.6, '#e9a868');
    sky.addColorStop(1, '#ffd894');
    c.fillStyle = sky;
    c.fillRect(0, 0, width, 0.56);
    const water = c.createLinearGradient(0, 0.55, 0, height);
    water.addColorStop(0, '#d99a63');
    water.addColorStop(1, '#5c4a58');
    c.fillStyle = water;
    c.fillRect(0, 0.55, width, height);
    for (let i = 0; i < 26; i++) {
      const x = 0.1 + i * 0.075;
      const top = 0.44 - ((i * 7) % 5) * 0.022;
      c.fillStyle = ['#5b3d3a', '#6d4a40', '#4c3538'][i % 3]!;
      c.fillRect(x, top, 0.074, 0.56 - top);
      c.fillStyle = '#ffd98c';
      if (i % 2 === 0) c.fillRect(x + 0.025, top + 0.04, 0.016, 0.022);
    }
    // Slender spire, a dome and a white harp-shaped bridge.
    c.fillStyle = '#3f2d33';
    c.beginPath();
    c.moveTo(0.62, 0.16);
    c.lineTo(0.632, 0.5);
    c.lineTo(0.608, 0.5);
    c.fill();
    c.fillRect(0.98, 0.33, 0.14, 0.14);
    c.beginPath();
    c.arc(1.05, 0.33, 0.06, Math.PI, 0);
    c.fill();
    line(
      c,
      [
        [1.32, 0.57],
        [1.82, 0.57],
      ],
      '#fff3dc',
      0.018,
    );
    line(
      c,
      [
        [1.42, 0.57],
        [1.47, 0.4],
        [1.6, 0.28],
      ],
      '#fff3dc',
      0.018,
    );
    for (let i = 0; i < 7; i++) {
      line(
        c,
        [
          [1.45 + i * 0.022, 0.46 - i * 0.027],
          [1.5 + i * 0.045, 0.57],
        ],
        '#fff3dcb0',
        0.004,
      );
    }
    for (let i = 0; i < 20; i++) {
      c.fillStyle = '#ffdf9e70';
      c.fillRect(0.14 + ((i * 0.37) % 1.7), 0.6 + (i % 5) * 0.03, 0.06, 0.006);
    }
    c.restore();
  },
  'mobile-display': (c, size, company) => {
    backdrop(c, size, '#3a1c66', '#6b3fae');
    logo(c, company, 0.16, 0.32, 0.14, size[0]);
    text(c, 'Collaboration', 0.16, 0.55, { size: 0.19, weight: 700 });
    text(c, 'Lounge', 0.16, 0.76, { size: 0.19, weight: 700 });
  },
  'mobile-whiteboard': (c, size) => {
    c.fillStyle = '#fbfaf8';
    c.fillRect(0, 0, ...size);
    notes(c, 0.1, 0.12, 6, 2, 0, 0.17);
    const boxes = [
      [0.95, 0.2],
      [0.75, 0.52],
      [1.2, 0.52],
      [0.95, 0.84],
    ] as const;
    for (const [from, to] of [
      [0, 1],
      [0, 2],
      [1, 3],
      [2, 3],
    ] as const) {
      line(c, [boxes[from], boxes[to]], '#8a63c9');
    }
    boxes.forEach(([x, y]) => {
      panel(c, x - 0.14, y - 0.07, 0.28, 0.14, '#ffffff', '#6b46a8');
    });
    notes(c, 1.36, 0.72, 2, 1, 3, 0.13);
  },
};
