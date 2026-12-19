import { expect, test } from 'vitest';

import { createOutline, inertiaPerMass, type Point } from './outline';

const outline = createOutline(48, 7);
const radii = outline.map((p) => Math.hypot(p.x, p.y));

function shoelaceCentroid(polygon: Point[]): Point {
  let doubleArea = 0;
  let x = 0;
  let y = 0;
  polygon.forEach((a, i) => {
    const b = polygon[(i + 1) % polygon.length] ?? a;
    const cross = a.x * b.y - b.x * a.y;
    doubleArea += cross;
    x += (a.x + b.x) * cross;
    y += (a.y + b.y) * cross;
  });
  return { x: x / (3 * doubleArea), y: y / (3 * doubleArea) };
}

test('has 72 vertices', () => {
  expect(outline).toHaveLength(72);
});

test('farthest vertex sits at the radius', () => {
  expect(Math.max(...radii)).toBeCloseTo(48, 6);
});

test('is clearly not a circle', () => {
  expect(Math.min(...radii)).toBeLessThan(48 * 0.88);
});

test('has ridges: many local maxima', () => {
  const at = (i: number) => radii[(i + radii.length) % radii.length] ?? 0;
  const peaks = radii.filter((r, i) => r > at(i - 1) && r >= at(i + 1)).length;
  expect(peaks).toBeGreaterThanOrEqual(8);
});

test('same seed, same outline', () => {
  expect(createOutline(48, 7)).toEqual(outline);
});

test('another seed gives another outline', () => {
  expect(createOutline(48, 8)).not.toEqual(outline);
});

test('centroid is the origin', () => {
  const centroid = shoelaceCentroid(outline);
  expect(centroid.x).toBeCloseTo(0, 6);
  expect(centroid.y).toBeCloseTo(0, 6);
});

test('inertia of a near-circle is half the radius squared', () => {
  const circle = Array.from({ length: 360 }, (_, i) => ({
    x: 10 * Math.cos((i * Math.PI) / 180),
    y: 10 * Math.sin((i * Math.PI) / 180),
  }));
  expect(inertiaPerMass(circle)).toBeCloseTo(50, 1);
});
