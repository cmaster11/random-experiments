export interface Point {
  x: number;
  y: number;
}

const VERTICES = 72;

// The low harmonics make the flat sides. The high harmonics make the ridges.
const HARMONICS = [
  { waves: 2, amplitude: 0.05 },
  { waves: 3, amplitude: 0.04 },
  { waves: 5, amplitude: 0.02 },
  { waves: 11, amplitude: 0.025 },
  { waves: 17, amplitude: 0.012 },
];

/** A lumpy polygon around its area centroid at (0, 0). The farthest vertex is `radius` away. */
export function createOutline(radius: number, seed: number): Point[] {
  const random = mulberry32(seed);
  const harmonics = HARMONICS.map((harmonic) => ({ ...harmonic, phase: random() * 2 * Math.PI }));
  const lumps = Array.from({ length: VERTICES }, (_, i) => {
    const angle = (i / VERTICES) * 2 * Math.PI;
    const distance = harmonics.reduce(
      (sum, { waves, amplitude, phase }) => sum + amplitude * Math.sin(waves * angle + phase),
      1,
    );
    return { x: distance * Math.cos(angle), y: distance * Math.sin(angle) };
  });

  const { centroid } = measure(lumps);
  const centered = lumps.map(({ x, y }) => ({ x: x - centroid.x, y: y - centroid.y }));
  const scale = radius / Math.max(...centered.map(({ x, y }) => Math.hypot(x, y)));
  return centered.map(({ x, y }) => ({ x: x * scale, y: y * scale }));
}

/** The second moment of area about the centroid, divided by the area. */
export function inertiaPerMass(outline: Point[]): number {
  const { area, centroid, secondMoment } = measure(outline);
  return secondMoment / area - (centroid.x ** 2 + centroid.y ** 2);
}

function measure(polygon: Point[]) {
  let area = 0;
  let momentX = 0;
  let momentY = 0;
  let secondMoment = 0;
  polygon.forEach((a, i) => {
    const b = polygon[(i + 1) % polygon.length] ?? a;
    const cross = a.x * b.y - b.x * a.y;
    area += cross / 2;
    momentX += ((a.x + b.x) * cross) / 6;
    momentY += ((a.y + b.y) * cross) / 6;
    secondMoment +=
      ((a.x ** 2 + a.x * b.x + b.x ** 2 + a.y ** 2 + a.y * b.y + b.y ** 2) * cross) / 12;
  });
  return { area, centroid: { x: momentX / area, y: momentY / area }, secondMoment };
}

/** A small random number generator with a seed. The numbers are in [0, 1). */
export function mulberry32(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), state | 1);
    t = (t + Math.imul(t ^ (t >>> 7), t | 61)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
  };
}
