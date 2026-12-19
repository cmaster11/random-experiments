import { expect, test } from 'vitest';

import { createOutline, inertiaPerMass, type Point } from './outline';
import { type Body, MAX_SPEED, type Shape, Simulation, type Size, STEP, stepBody } from './physics';

const outline = createOutline(48, 7);
const shape: Shape = { outline, inertia: inertiaPerMass(outline) };
const room: Size = { width: 400, height: 800 };
const down: Point = { x: 0, y: 1 };

function still(x: number, y: number): Body {
  return { x, y, angle: 0, vx: 0, vy: 0, spin: 0 };
}

function run(body: Body, seconds: number, gravity: Point, size = room): Body[] {
  const states: Body[] = [];
  for (let i = 0; i < Math.round(seconds / STEP); i++) {
    body = stepBody(body, shape, size, gravity);
    states.push(body);
  }
  return states;
}

function last(states: Body[]): Body {
  const body = states[states.length - 1];
  if (!body) throw new Error('No steps');
  return body;
}

function bounds(body: Body) {
  const cos = Math.cos(body.angle);
  const sin = Math.sin(body.angle);
  const xs = outline.map((p) => body.x + p.x * cos - p.y * sin);
  const ys = outline.map((p) => body.y + p.x * sin + p.y * cos);
  return {
    left: Math.min(...xs),
    right: Math.max(...xs),
    top: Math.min(...ys),
    bottom: Math.max(...ys),
  };
}

function distanceOutside(body: Body, size: Size): number {
  const { left, right, top, bottom } = bounds(body);
  return Math.max(-left, right - size.width, -top, bottom - size.height);
}

const resting = last(run(still(200, 300), 8, down));

test('falls and comes to rest on the floor', () => {
  expect(Math.hypot(resting.vx, resting.vy)).toBeLessThan(2);
  expect(Math.abs(resting.spin)).toBeLessThan(0.05);
  expect(Math.abs(bounds(resting).bottom - room.height)).toBeLessThan(1);
});

test.each([
  ['upright', down],
  ['almost flat', { x: 0, y: 0.3 }],
  ['tilted toward a corner', { x: 0.5, y: 0.85 }],
])('any throw comes to rest, with the phone %s', (_pose, gravity) => {
  for (let i = 0; i < 30; i++) {
    const thrown = {
      x: 60 + i * 9,
      y: 100 + i * 15,
      angle: i * 1.3,
      vx: ((i % 7) - 3) * 300,
      vy: ((i % 5) - 2) * 300,
      spin: ((i % 3) - 1) * 5,
    };
    const states = run(last(run(thrown, 14, gravity)), 1, gravity);
    expect(Math.max(...states.map(({ vx, vy }) => Math.hypot(vx, vy)))).toBeLessThan(2);
    expect(Math.max(...states.map(({ spin }) => Math.abs(spin)))).toBeLessThan(0.05);
  }
});

test('rolls, not slides, when tilted', () => {
  const body = last(run(resting, 0.4, { x: 0.5, y: 0.85 }));
  expect(body.x - resting.x).toBeGreaterThan(20);
  expect(body.angle - resting.angle).toBeGreaterThan(0.3);
});

test('wobbles while it rolls', () => {
  const ys = run(resting, 1, { x: 0.5, y: 0.85 }, { ...room, width: 5000 }).map(({ y }) => y);
  expect(Math.max(...ys) - Math.min(...ys)).toBeGreaterThan(2);
});

test('a small tilt does not move a felafel on its flat side', () => {
  const body = last(run(resting, 2, { x: 0.02, y: 1 }));
  expect(Math.abs(body.x - resting.x)).toBeLessThan(5);
});

test('a steady tilt does not make a resting felafel creep', () => {
  const body = last(run(resting, 10, { x: 0.1, y: 1 }));
  expect(Math.abs(body.x - resting.x)).toBeLessThan(0.5);
});

test('never leaves the room', () => {
  let body = still(200, 300);
  let worst = -Infinity;
  for (let time = 0; time < 60; time += STEP) {
    const turn = (time / 1.7) * 2 * Math.PI;
    body = stepBody(body, shape, room, { x: Math.sin(turn), y: Math.cos(turn) });
    worst = Math.max(worst, distanceOutside(body, room));
  }
  expect(worst).toBeLessThan(2);
});

test('comes back when the room shrinks', () => {
  const small = { width: 300, height: 500 };
  expect(distanceOutside(last(run(resting, 2, down, small)), small)).toBeLessThan(2);
});

test('a hard hit bounces', () => {
  const states = run({ ...still(200, 300), vx: 1000 }, 0.5, { x: 0, y: 0 });
  expect(last(states).vx).toBeLessThan(-200);
});

test('a throw never goes faster than the maximum speed', () => {
  const body = stepBody({ ...still(200, 300), vx: 9000, vy: -9000 }, shape, room, down);
  expect(Math.hypot(body.vx, body.vy)).toBeLessThanOrEqual(MAX_SPEED + 1e-6);
});

test('a long pause does not jump', () => {
  const paused = new Simulation(shape, still(200, 300));
  const capped = new Simulation(shape, still(200, 300));
  paused.advance(60, room, down);
  capped.advance(0.1, room, down);
  expect(paused.body).toEqual(capped.body);
  expect(paused.body.y).toBeGreaterThan(300);
});

test('keeps the time that is left after the last whole step', () => {
  const simulation = new Simulation(shape, still(200, 300));
  simulation.advance(STEP * 0.6, room, down);
  expect(simulation.body).toEqual(still(200, 300));
  simulation.advance(STEP * 0.6, room, down);
  expect(simulation.body).toEqual(stepBody(still(200, 300), shape, room, down));
});
