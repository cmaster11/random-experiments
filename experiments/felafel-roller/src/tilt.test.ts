import { afterEach, expect, test, vi } from 'vitest';

import { gravityFromOrientation, needsPermission, requestPermission, screenAngle } from './tilt';

afterEach(() => {
  vi.unstubAllGlobals();
});

test.each([
  ['upright portrait', 90, 0, 0, 0, 1],
  ['flat on a table', 0, 0, 0, 0, 0],
  ['right side down', 0, 90, 0, 1, 0],
  ['left side down', 0, -90, 0, -1, 0],
  ['upside down', -90, 0, 0, 0, -1],
  ['landscape, device turned left', 0, -90, 90, 0, 1],
  ['landscape, device turned right', 0, 90, 270, 0, 1],
])('%s', (_name, beta, gamma, angle, x, y) => {
  const gravity = gravityFromOrientation(beta, gamma, angle);
  expect(gravity?.x).toBeCloseTo(x, 6);
  expect(gravity?.y).toBeCloseTo(y, 6);
});

test('ignores an event without angles', () => {
  expect(gravityFromOrientation(null, null, 0)).toBeNull();
});

test.each([
  ['the screen orientation', { orientation: { angle: 90 } }, 0, 90],
  ['the window orientation of an old iOS', {}, -90, -90],
  ['no orientation at all', {}, undefined, 0],
])('reads the screen angle from %s', (_name, screen, orientation, angle) => {
  vi.stubGlobal('screen', screen);
  vi.stubGlobal('orientation', orientation);
  expect(screenAngle()).toBe(angle);
});

test('needs a permission only where the browser can ask for it', () => {
  expect(needsPermission()).toBe(false);
  vi.stubGlobal('DeviceOrientationEvent', {});
  expect(needsPermission()).toBe(false);
  vi.stubGlobal('DeviceOrientationEvent', { requestPermission: () => Promise.resolve('granted') });
  expect(needsPermission()).toBe(true);
});

test.each([
  ['granted', () => Promise.resolve('granted'), true],
  ['denied', () => Promise.resolve('denied'), false],
  ['failed', () => Promise.reject(new Error('Not a user gesture')), false],
])('a %s request', async (_name, answer, granted) => {
  vi.stubGlobal('DeviceOrientationEvent', { requestPermission: answer });
  expect(await requestPermission()).toBe(granted);
});
