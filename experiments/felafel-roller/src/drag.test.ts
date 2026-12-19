import { expect, test } from 'vitest';

import { isTap, throwVelocity } from './drag';

test('a steady drag throws at the speed of the pointer', () => {
  const trail = [0, 20, 40, 60, 80, 100, 120].map((time) => ({ time, x: time * 2, y: -time }));
  const velocity = throwVelocity(trail, 120);
  expect(velocity.x).toBeCloseTo(2000, 6);
  expect(velocity.y).toBeCloseTo(-1000, 6);
});

test('only the last 100 ms count', () => {
  const trail = [
    { time: 0, x: 0, y: 0 },
    { time: 850, x: 900, y: 900 },
    { time: 900, x: 900, y: 900 },
    { time: 950, x: 910, y: 900 },
  ];
  expect(throwVelocity(trail, 950)).toEqual({ x: 100, y: 0 });
});

test('a throw survives a slow page, with samples 60 ms apart', () => {
  const trail = [0, 60, 120].map((time) => ({ time, x: time * 2, y: 0 }));
  expect(throwVelocity(trail, 120).x).toBeCloseTo(2000, 6);
});

test('a throw survives with one sample in the last 100 ms', () => {
  const trail = [
    { time: 0, x: 0, y: 0 },
    { time: 120, x: 240, y: 0 },
  ];
  expect(throwVelocity(trail, 120).x).toBeCloseTo(2000, 6);
});

test('a 50 ms flick after a 500 ms hold throws at the speed of the flick', () => {
  const trail = [0, 500, 1550 / 3, 1600 / 3, 550].map((time) => ({
    time,
    x: 2 * Math.max(0, time - 500),
    y: 0,
  }));
  const { x } = throwVelocity(trail, 550);
  expect(x).toBeGreaterThan(1800);
  expect(x).toBeLessThan(2200);
});

test('a pause before the release gives no throw', () => {
  const trail = [
    { time: 0, x: 0, y: 0 },
    { time: 50, x: 500, y: 0 },
  ];
  expect(throwVelocity(trail, 400)).toEqual({ x: 0, y: 0 });
});

test('a tap gives no throw', () => {
  expect(throwVelocity([{ time: 70, x: 5, y: 5 }], 70)).toEqual({ x: 0, y: 0 });
});

test('a drag within one tick of a coarse clock gives no throw', () => {
  const trail = [
    { time: 100, x: 0, y: 0 },
    { time: 100, x: 40, y: 0 },
  ];
  expect(throwVelocity(trail, 100)).toEqual({ x: 0, y: 0 });
});

test.each([
  ['still', [{ time: 0, x: 50, y: 50 }], true],
  [
    'shaky',
    [
      { time: 0, x: 50, y: 50 },
      { time: 10, x: 55, y: 45 },
    ],
    true,
  ],
  [
    'dragged',
    [
      { time: 0, x: 50, y: 50 },
      { time: 10, x: 50, y: 62 },
    ],
    false,
  ],
  [
    'dragged and back',
    [
      { time: 0, x: 50, y: 50 },
      { time: 10, x: 90, y: 50 },
      { time: 20, x: 50, y: 50 },
    ],
    false,
  ],
])('a %s pointer is a tap or not', (_name, trail, expected) => {
  expect(isTap(trail)).toBe(expected);
});
