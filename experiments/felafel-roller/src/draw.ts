import { mulberry32, type Point } from './outline';

const SEED = 5;
const CRUMBS = 700;
const HERBS = 20;
const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));

const CRUST = '#84481a';
const RIM = '#5b2c0e';

/** Draws the felafel with its center in the middle of a square canvas, `2 * radius` wide. */
export function drawFelafel(
  outline: Point[],
  radius: number,
  pixelRatio: number,
): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  const side = Math.ceil(2 * radius * pixelRatio);
  canvas.width = side;
  canvas.height = side;
  const context = canvas.getContext('2d');
  if (!context) return canvas;

  // From here on, the ball has the radius 1.
  context.scale(side / 2, side / 2);
  context.translate(1, 1);
  const edge = new Path2D();
  for (const { x, y } of outline) edge.lineTo(x / radius, y / radius);
  edge.closePath();
  context.clip(edge);
  context.fillStyle = CRUST;
  context.fill(edge);

  const random = mulberry32(SEED);
  for (const i of shuffled(CRUMBS, random)) {
    const tone = random();
    const size = 0.035 + 0.06 * random() ** 2;
    drawBit(context, random, {
      // Even density on the half of the ball that faces the viewer.
      distance: Math.sqrt(1 - ((i + random()) / CRUMBS) ** 2),
      angle: i * GOLDEN_ANGLE + random() * 0.15,
      length: size * (1 + 0.5 * random()),
      width: size,
      color: `hsl(${String(24 + 9 * tone)} 64% ${String(26 + 21 * tone)}%)`,
      top: `hsl(${String(28 + 9 * tone)} 66% ${String(33 + 27 * tone)}%)`,
    });
  }
  for (let i = 0; i < HERBS; i++) {
    drawBit(context, random, {
      distance: Math.sqrt((i + random()) / HERBS) * 0.93,
      angle: i * GOLDEN_ANGLE + random(),
      length: 0.06 + 0.04 * random(),
      width: 0.03 + 0.02 * random(),
      color: '#48651f',
      top: '#7c9c3c',
    });
  }

  const shade = context.createRadialGradient(0, 0, 0.45, 0, 0, 1);
  shade.addColorStop(0, 'rgb(64 26 6 / 0)');
  shade.addColorStop(0.65, 'rgb(64 26 6 / 0.2)');
  shade.addColorStop(1, 'rgb(64 26 6 / 0.65)');
  context.fillStyle = shade;
  context.fill(edge);
  context.strokeStyle = RIM;
  context.lineWidth = 0.05;
  context.stroke(edge);
  return canvas;
}

interface Bit {
  distance: number;
  angle: number;
  length: number;
  width: number;
  color: string;
  top: string;
}

/** An irregular crumb or herb fleck. It looks narrower near the edge of the ball. */
function drawBit(context: CanvasRenderingContext2D, random: () => number, bit: Bit): void {
  context.save();
  context.rotate(bit.angle);
  context.translate(bit.distance, 0);
  context.scale(Math.max(0.4, Math.sqrt(1 - bit.distance ** 2)), 1);
  context.rotate(random() * 2 * Math.PI);
  const shape = blob(random, bit.length, bit.width);
  for (const [scale, color] of [
    [1.3, 'rgb(58 24 6 / 0.45)'],
    [1, bit.color],
    [0.6, bit.top],
  ] as const) {
    context.save();
    context.scale(scale, scale);
    context.fillStyle = color;
    context.fill(shape);
    context.restore();
  }
  context.restore();
}

/** Smooth curves through the middles of the sides of a random polygon. */
function blob(random: () => number, length: number, width: number): Path2D {
  const corners = Array.from({ length: 7 }, (_, i) => {
    const turn = (i / 7) * 2 * Math.PI;
    const reach = 0.6 + 0.9 * random();
    return { x: reach * length * Math.cos(turn), y: reach * width * Math.sin(turn) };
  });
  const path = new Path2D();
  corners.forEach((corner, i) => {
    const next = corners[(i + 1) % corners.length] ?? corner;
    const middle = [(corner.x + next.x) / 2, (corner.y + next.y) / 2] as const;
    if (i === 0) path.moveTo(...middle);
    else path.quadraticCurveTo(corner.x, corner.y, ...middle);
  });
  path.closePath();
  return path;
}

function shuffled(count: number, random: () => number): number[] {
  return Array.from({ length: count }, (_, i) => ({ i, order: random() }))
    .sort((a, b) => a.order - b.order)
    .map(({ i }) => i);
}
