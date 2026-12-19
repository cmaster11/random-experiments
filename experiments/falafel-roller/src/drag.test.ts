import { expect, test } from 'vitest';

import { throwVelocity } from './drag';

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
