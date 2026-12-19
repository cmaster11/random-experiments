import { expect, test } from 'vitest';

import { placeTooltip } from './tooltip';

const viewport = { width: 400, height: 800 };
const tooltip = { width: 50, height: 20 };

test('sits centered above the falafel', () => {
  expect(placeTooltip({ x: 200, y: 700 }, 48, tooltip, viewport)).toEqual({ x: 175, y: 626 });
});

test('moves below a falafel at the top', () => {
  expect(placeTooltip({ x: 200, y: 48 }, 48, tooltip, viewport)).toEqual({ x: 175, y: 102 });
});

test.each([
  ['bottom left', 10, 790],
  ['bottom right', 390, 790],
  ['top left', 10, 10],
  ['top right', 390, 10],
])('stays inside the viewport with the falafel at the %s', (_corner, x, y) => {
  const place = placeTooltip({ x, y }, 48, { width: 120, height: 20 }, viewport);
  expect(place.x).toBeGreaterThanOrEqual(0);
  expect(place.x).toBeLessThanOrEqual(viewport.width - 120);
  expect(place.y).toBeGreaterThanOrEqual(0);
  expect(place.y).toBeLessThanOrEqual(viewport.height - 20);
});
