import { expect, type Page, test } from '@playwright/test';

import type { Point } from '../src/outline';

const SCRIPT = '<script src="/felafel.js"></script>';
const HOST = '[data-felafel-roller]';
const GREETING = "Felafel! Rollin', vibin'!";

interface HostPage {
  head?: string;
  body?: string;
  headers?: Record<string, string>;
}

async function openHost(page: Page, { head = '', body = SCRIPT, headers = {} }: HostPage = {}) {
  await page.route('/host', (route) =>
    route.fulfill({
      contentType: 'text/html',
      headers,
      body: `<!doctype html><html><head>${head}</head><body>${body}</body></html>`,
    }),
  );
  await page.goto('/host');
}

async function turnPhone(page: Page, beta: number | null, gamma: number | null) {
  await page.evaluate(
    (angles) => {
      dispatchEvent(new DeviceOrientationEvent('deviceorientation', angles));
    },
    { beta, gamma },
  );
}

async function openWithFelafel(page: Page, host?: HostPage) {
  await openHost(page, host);
  await turnPhone(page, 90, 0);
  await expect(page.locator(`${HOST} canvas`)).toBeVisible();
}

type Answer = 'granted' | 'denied' | 'failed' | 'pending' | 'slow';

/** Makes the browser ask for the permission, as iOS does. */
async function stubPermission(page: Page, answer: Answer) {
  await page.addInitScript((result) => {
    Object.assign(DeviceOrientationEvent, {
      requestPermission: () => {
        const { dataset } = document.documentElement;
        dataset.requests = String(Number(dataset.requests ?? 0) + 1);
        if (result === 'slow') {
          return new Promise((resolve) => {
            setTimeout(resolve, 800, 'granted');
          });
        }
        if (result === 'pending') return new Promise(() => undefined);
        return result === 'failed' ? Promise.reject(new Error(result)) : Promise.resolve(result);
      },
    });
  }, answer);
}

async function requests(page: Page): Promise<number> {
  return Number(await page.locator('html').getAttribute('data-requests'));
}

/** Counts the animation loops and the tilt listeners that the script keeps. */
async function watchActivity(page: Page) {
  await page.addInitScript(() => {
    const activity = { loops: 0, listeners: 0 };
    const waiting = new Set<number>();
    const watching = new Set<EventListener>();
    const request = window.requestAnimationFrame.bind(window);
    const cancel = window.cancelAnimationFrame.bind(window);
    const listen = window.addEventListener.bind(window);
    const unlisten = window.removeEventListener.bind(window);
    Object.assign(window, {
      activity,
      requestAnimationFrame: (callback: FrameRequestCallback) => {
        const id = request((now) => {
          waiting.delete(id);
          callback(now);
          activity.loops = waiting.size;
        });
        waiting.add(id);
        activity.loops = waiting.size;
        return id;
      },
      cancelAnimationFrame: (id: number) => {
        cancel(id);
        waiting.delete(id);
        activity.loops = waiting.size;
      },
      addEventListener: (type: string, listener: EventListener) => {
        if (type === 'deviceorientation') watching.add(listener);
        activity.listeners = watching.size;
        listen(type, listener);
      },
      removeEventListener: (type: string, listener: EventListener) => {
        if (type === 'deviceorientation') watching.delete(listener);
        activity.listeners = watching.size;
        unlisten(type, listener);
      },
    });
  });
}

async function activity(page: Page) {
  return page.evaluate(
    () => (window as unknown as { activity: { loops: number; listeners: number } }).activity,
  );
}

function collectErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => errors.push(message.text()));
  return errors;
}

/** Where the drawn pixels of the felafel are on the screen. The canvas is larger than these. */
async function felafel(page: Page) {
  return page.locator(`${HOST} canvas`).evaluate((element) => {
    const canvas = element as HTMLCanvasElement;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('No 2D context');
    const { data } = context.getImageData(0, 0, canvas.width, canvas.height);
    const matrix = new DOMMatrix(getComputedStyle(canvas).transform);
    const radius = canvas.offsetWidth / 2;
    const scale = canvas.offsetWidth / canvas.width;
    const xs: number[] = [];
    const ys: number[] = [];
    for (let row = 0; row < canvas.height; row++) {
      for (let column = 0; column < canvas.width; column++) {
        if ((data[4 * (row * canvas.width + column) + 3] ?? 0) < 128) continue;
        const x = (column + 0.5) * scale - radius;
        const y = (row + 0.5) * scale - radius;
        xs.push(matrix.a * x + matrix.c * y + matrix.e + radius);
        ys.push(matrix.b * x + matrix.d * y + matrix.f + radius);
      }
    }
    const min = (values: number[]) => values.reduce((a, b) => Math.min(a, b));
    const max = (values: number[]) => values.reduce((a, b) => Math.max(a, b));
    return {
      x: matrix.e + radius,
      y: matrix.f + radius,
      // The matrix would lose the full turns.
      angle: Number(/rotate\((.*)rad\)/.exec(canvas.style.transform)?.[1]),
      left: min(xs),
      right: max(xs),
      top: min(ys),
      bottom: max(ys),
    };
  });
}

async function expectOnFloor(page: Page, height: number) {
  await page.waitForTimeout(3000);
  const { bottom } = await felafel(page);
  expect(Math.abs(bottom - height)).toBeLessThan(15);
}

async function grab(page: Page) {
  const { x, y } = await felafel(page);
  await page.mouse.move(x, y);
  await page.mouse.down();
}

async function tap(page: Page) {
  await grab(page);
  await page.mouse.up();
}

async function expectTooltipInside(page: Page, text: string, width: number, height: number) {
  const box = await page.getByText(text, { exact: true }).boundingBox();
  const ball = await felafel(page);
  if (!box) throw new Error('No tooltip');
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(width);
  expect(box.y).toBeGreaterThanOrEqual(0);
  expect(box.y + box.height).toBeLessThanOrEqual(height);
  expect(box.y + box.height <= ball.top || box.y >= ball.bottom).toBe(true);
}

/** Replaces the body and runs the script again, as some sites do for each navigation. */
async function swapBody(page: Page) {
  await page.evaluate(
    () =>
      new Promise((resolve) => {
        const body = document.createElement('body');
        const script = document.createElement('script');
        script.src = '/felafel.js';
        script.onload = resolve;
        body.append(script);
        document.body.replaceWith(body);
      }),
  );
}

async function waitFrames(page: Page, count: number) {
  await page.evaluate(async (frames) => {
    for (let i = 0; i < frames; i++) await new Promise(requestAnimationFrame);
  }, count);
}

async function expectTooltipNear(page: Page, text: string) {
  const box = await page.getByText(text, { exact: true }).boundingBox();
  const ball = await felafel(page);
  if (!box) throw new Error('No tooltip');
  expect(Math.abs(box.x + box.width / 2 - ball.x)).toBeLessThan(3);
  const gap = ball.top - (box.y + box.height);
  expect(gap).toBeGreaterThan(3);
  expect(gap).toBeLessThan(20);
  expect(box.height).toBeLessThan(30);
}

test.describe('who sees the felafel', () => {
  test('nothing is added without an event', async ({ page }) => {
    await watchActivity(page);
    await openHost(page);
    await page.waitForTimeout(500);
    await expect(page.locator(HOST)).toHaveCount(0);
    expect((await activity(page)).loops).toBe(0);
  });

  test('nothing is added after an event without angles', async ({ page }) => {
    await watchActivity(page);
    await openHost(page);
    await turnPhone(page, null, null);
    await page.waitForTimeout(500);
    await expect(page.locator(HOST)).toHaveCount(0);
    expect((await activity(page)).loops).toBe(0);
  });

  test('the first real event adds the felafel', async ({ page }) => {
    await openHost(page);
    await turnPhone(page, null, null);
    await turnPhone(page, 90, 0);
    await expect(page.locator(`${HOST} canvas`)).toBeVisible();
  });

  test.describe('on a laptop without a touchscreen', () => {
    test.use({ hasTouch: false });

    test('nothing is added after a real event', async ({ page }) => {
      await openHost(page);
      await turnPhone(page, 90, 0);
      await page.waitForTimeout(500);
      await expect(page.locator(HOST)).toHaveCount(0);
    });

    test('nothing is added where the browser can ask for the permission', async ({ page }) => {
      await stubPermission(page, 'granted');
      await openHost(page);
      await page.waitForTimeout(500);
      await expect(page.locator(HOST)).toHaveCount(0);
    });
  });
});

test.describe('motion', () => {
  test('falls to the floor', async ({ page }) => {
    await openWithFelafel(page);
    await expectOnFloor(page, 600);
  });

  test('rolls when the phone tilts', async ({ page }) => {
    await openWithFelafel(page);
    await page.waitForTimeout(3000);
    const before = await felafel(page);
    await turnPhone(page, 45, 40);
    await expect
      .poll(async () => (await felafel(page)).x - before.x, { timeout: 2000 })
      .toBeGreaterThan(80);
    expect(Math.abs((await felafel(page)).angle - before.angle)).toBeGreaterThan(0.1);
  });

  test('drag and throw', async ({ page }) => {
    await openWithFelafel(page);
    await page.waitForTimeout(3000);
    const start = await felafel(page);

    // The events carry their own times, so the speed of the test machine does not matter.
    const session = await page.context().newCDPSession(page);
    const epoch = Date.now() / 1000;
    const mouse = (type: 'Pressed' | 'Moved' | 'Released', at: number, x: number, y: number) =>
      session.send('Input.dispatchMouseEvent', {
        type: `mouse${type}`,
        timestamp: epoch + at / 1000,
        x,
        y,
        button: 'left',
        buttons: type === 'Released' ? 0 : 1,
        clickCount: 1,
      });
    await mouse('Pressed', 0, start.x, start.y);
    await mouse('Moved', 300, 400, 300);
    await mouse('Moved', 900, 400, 300);
    await waitFrames(page, 2);
    const held = await felafel(page);
    expect(Math.hypot(held.x - 400, held.y - 300)).toBeLessThan(15);

    // On a phone that lies flat, only the throw moves the felafel.
    await turnPhone(page, 0, 0);
    await mouse('Moved', 1020, 370, 270);
    await mouse('Released', 1025, 370, 270);
    await expect
      .poll(async () => {
        const { x, y } = await felafel(page);
        return Math.min(held.x - x, held.y - y);
      })
      .toBeGreaterThan(60);
  });

  test('falls when the browser cancels the touch', async ({ browser }) => {
    const page = await browser.newPage({ hasTouch: true });
    await openWithFelafel(page);
    await page.waitForTimeout(3000);
    const { x, y } = await felafel(page);
    const session = await page.context().newCDPSession(page);
    const touch = (type: 'touchStart' | 'touchMove' | 'touchCancel', points: Point[]) =>
      session.send('Input.dispatchTouchEvent', { type, touchPoints: points });
    await touch('touchStart', [{ x, y }]);
    await touch('touchMove', [{ x: 400, y: 300 }]);
    await waitFrames(page, 2);
    expect(Math.abs((await felafel(page)).y - 300)).toBeLessThan(15);
    await touch('touchCancel', []);
    await expectOnFloor(page, 600);
    await page.close();
  });

  test('stays inside after a resize', async ({ page }) => {
    await openWithFelafel(page);
    await page.waitForTimeout(3000);
    await page.setViewportSize({ width: 320, height: 400 });
    await page.waitForTimeout(1000);
    const { left, right, top, bottom } = await felafel(page);
    expect(left).toBeGreaterThan(-1);
    expect(right).toBeLessThan(321);
    expect(top).toBeGreaterThan(-1);
    expect(bottom).toBeLessThan(401);
  });

  test('respects reduced motion', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await openWithFelafel(page);
    const before = await felafel(page);
    expect(Math.abs(before.x - 400)).toBeLessThan(1);
    expect(Math.abs(before.bottom - 600)).toBeLessThan(1);
    await page.waitForTimeout(1000);
    expect(await felafel(page)).toEqual(before);

    await grab(page);
    await page.mouse.move(400, 300, { steps: 5 });
    await page.mouse.up();
    await page.waitForTimeout(200);
    expect((await felafel(page)).y).not.toBeCloseTo(before.y, 0);
  });
});

test.describe('the host page', () => {
  test('stays usable', async ({ page }) => {
    await openWithFelafel(page, {
      body: `<div style="height: 3000px"></div>
        <button style="position: fixed; left: 350px; top: 280px">Order</button>${SCRIPT}`,
    });
    await page.evaluate(() => {
      document.querySelector('button')?.addEventListener('click', () => {
        document.title = 'ordered';
      });
    });
    await page.waitForTimeout(3000);
    await page.mouse.click(365, 290);
    await expect(page).toHaveTitle('ordered');
    await page.mouse.wheel(0, 400);
    await expect.poll(() => page.evaluate(() => scrollY)).toBe(400);
  });

  test('keeps its focus', async ({ page }) => {
    await openWithFelafel(page, { body: `<input autofocus />${SCRIPT}` });
    await page.waitForTimeout(3000);
    await tap(page);
    await expect(page.locator('input')).toBeFocused();
  });

  test('does not restyle the felafel', async ({ page }) => {
    await openWithFelafel(page, {
      head: `<style>
        body { padding: 50px }
        body > div { width: 200px; margin: 80px; border: 9px solid; opacity: 0.1 }
        canvas, div { display: none }
      </style>`,
    });
    const box = await page.locator(HOST).boundingBox();
    expect(box).toEqual({ x: 0, y: 0, width: 800, height: 600 });
    await expect(page.locator(HOST)).toHaveCSS('opacity', '1');
  });

  test('cannot scroll the felafel off the floor', async ({ page }) => {
    await openWithFelafel(page);
    await expectOnFloor(page, 600);
    await page.locator(`${HOST} canvas`).evaluate((canvas) => {
      canvas.scrollIntoView();
    });
    expect(await page.locator(HOST).evaluate((host) => host.scrollTop)).toBe(0);
  });

  test('can have a strict CSP', async ({ page }) => {
    const errors = collectErrors(page);
    await openWithFelafel(page, {
      headers: { 'Content-Security-Policy': "default-src 'none'; script-src 'self'" },
    });
    await expectOnFloor(page, 600);
    expect(errors).toEqual([]);
  });

  test('can load the script from the head', async ({ page }) => {
    const errors = collectErrors(page);
    await openWithFelafel(page, { head: SCRIPT, body: '<p>Menu</p>' });
    await expect(page.locator(HOST)).toHaveCount(1);
    expect(errors).toEqual([]);
  });

  test('a click on the felafel does not reach it', async ({ page }) => {
    await openWithFelafel(page);
    await page.evaluate(() => {
      for (const type of ['pointerdown', 'mousedown', 'mouseup', 'click']) {
        document.addEventListener(type, () => (document.title += type));
      }
    });
    await page.waitForTimeout(3000);
    await tap(page);
    await expect(page.getByText(GREETING)).toBeVisible();
    await expect(page).toHaveTitle('');
  });

  test('can swap its body and run the script again', async ({ page }) => {
    await watchActivity(page);
    await openWithFelafel(page);
    for (let i = 0; i < 3; i++) {
      await swapBody(page);
      await turnPhone(page, 90, 0);
      await expect(page.locator(`${HOST} canvas`)).toBeVisible();
    }
    await waitFrames(page, 5);
    expect(await activity(page)).toEqual({ loops: 1, listeners: 1 });
  });

  test('can remove the felafel while it waits for the first touch', async ({ page }) => {
    await watchActivity(page);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await openWithFelafel(page);
    expect(await activity(page)).toEqual({ loops: 0, listeners: 1 });
    await page.locator(HOST).evaluate((host) => {
      host.remove();
    });
    await waitFrames(page, 5);
    expect(await activity(page)).toEqual({ loops: 0, listeners: 0 });
  });

  test('can remove the felafel while the visitor answers', async ({ page }) => {
    await watchActivity(page);
    await stubPermission(page, 'slow');
    await openHost(page);
    await page.waitForTimeout(3000);
    await tap(page);
    await page.locator(HOST).evaluate((host) => {
      host.remove();
    });
    await page.waitForTimeout(1500);
    expect(await activity(page)).toEqual({ loops: 0, listeners: 0 });
  });

  test('can put the same body back', async ({ page }) => {
    await watchActivity(page);
    await openWithFelafel(page);
    const body = await page.evaluateHandle(() => {
      const old = document.body;
      old.replaceWith(document.createElement('body'));
      return old;
    });
    await expect.poll(() => activity(page)).toEqual({ loops: 0, listeners: 0 });
    await body.evaluate(
      (old) =>
        new Promise((resolve) => {
          document.body.replaceWith(old);
          const script = document.createElement('script');
          script.src = '/felafel.js';
          script.onload = resolve;
          old.append(script);
        }),
    );
    await turnPhone(page, 90, 0);
    await expect(page.locator(HOST)).toHaveCount(1);
    await page.waitForTimeout(3000);
    const before = await felafel(page);
    await turnPhone(page, 45, 40);
    await expect.poll(async () => (await felafel(page)).x - before.x).toBeGreaterThan(80);
  });

  test('can restore a copy of an old body', async ({ page }) => {
    await openWithFelafel(page);
    await page.evaluate(() => {
      document.body.replaceWith(document.body.cloneNode(true));
      const script = document.createElement('script');
      script.src = '/felafel.js';
      document.body.append(script);
      return new Promise((resolve) => (script.onload = resolve));
    });
    await turnPhone(page, 90, 0);
    await expect(page.locator(`${HOST} canvas`)).toBeVisible();
    await expect(page.locator(HOST)).toHaveCount(1);
  });

  test('can load the script twice', async ({ page }) => {
    await openWithFelafel(page, { body: SCRIPT + SCRIPT });
    await turnPhone(page, 90, 0);
    await expect(page.locator(HOST)).toHaveCount(1);
  });

  test('can load the script twice where the browser asks', async ({ page }) => {
    await stubPermission(page, 'granted');
    await openHost(page, { body: SCRIPT + SCRIPT });
    await expect(page.locator(HOST)).toHaveCount(1);
  });
});

test.describe('the tap', () => {
  test('asks for the permission, and the greeting replaces the tooltip', async ({ page }) => {
    await stubPermission(page, 'granted');
    await openHost(page);
    const tooltip = page.getByText('tap me', { exact: true });
    await expect(tooltip).toBeVisible();
    await page.waitForTimeout(3000);
    expect(await requests(page)).toBe(0);

    await tap(page);
    await expect(tooltip).toHaveCount(0);
    await expect(page.getByText(GREETING, { exact: true })).toBeVisible();
    expect(await requests(page)).toBe(1);

    const before = await felafel(page);
    await turnPhone(page, 45, 40);
    await expect.poll(async () => (await felafel(page)).x - before.x).toBeGreaterThan(80);
    await expect(tooltip).toHaveCount(0);
  });

  for (const answer of ['denied', 'failed'] as const) {
    test(`a ${answer} request removes everything`, async ({ page }) => {
      const errors = collectErrors(page);
      await watchActivity(page);
      await stubPermission(page, answer);
      await openHost(page);
      await expect(page.locator(`${HOST} canvas`)).toBeVisible();
      expect(await activity(page)).toEqual({ loops: 1, listeners: 1 });
      await page.waitForTimeout(3000);

      await tap(page);
      await expect(page.locator(HOST)).toHaveCount(0);
      await page.waitForTimeout(300);
      expect(await activity(page)).toEqual({ loops: 0, listeners: 0 });
      expect(errors).toEqual([]);
    });
  }

  test('is not needed after a grant on an earlier page', async ({ page }) => {
    await stubPermission(page, 'granted');
    await openHost(page);
    await expect(page.getByText('tap me')).toBeVisible();
    await turnPhone(page, 90, 0);
    await expect(page.getByText('tap me')).toHaveCount(0);
  });

  test('no tooltip when no tap is needed', async ({ page }) => {
    await openWithFelafel(page);
    await waitFrames(page, 5);
    expect(await page.getByText('tap me').count()).toBe(0);
  });

  test('the tooltip follows the felafel', async ({ page }) => {
    await stubPermission(page, 'granted');
    await openHost(page);
    await page.waitForTimeout(3000);
    await expectTooltipNear(page, 'tap me');
    await grab(page);
    for (const [x, y] of [
      [200, 200],
      [600, 400],
    ] as const) {
      await page.mouse.move(x, y, { steps: 5 });
      await waitFrames(page, 2);
      expect(Math.abs((await felafel(page)).x - x)).toBeLessThan(15);
      await expectTooltipNear(page, 'tap me');
    }
  });

  test('a click on the tooltip reaches the page', async ({ page }) => {
    await stubPermission(page, 'granted');
    await openHost(page, {
      body: `<button style="position: fixed; inset: 0; width: 100%">Order</button>${SCRIPT}`,
    });
    await page.evaluate(() => {
      document.querySelector('button')?.addEventListener('click', () => {
        document.title = 'ordered';
      });
    });
    await page.waitForTimeout(3000);
    const box = await page.getByText('tap me', { exact: true }).boundingBox();
    if (!box) throw new Error('No tooltip');
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    await expect(page).toHaveTitle('ordered');
  });

  test('the tooltip reads from left to right on a right-to-left page', async ({ page }) => {
    await stubPermission(page, 'granted');
    await openHost(page, { body: `<script>document.dir = 'rtl'</script>${SCRIPT}` });
    await expect(page.getByText('tap me', { exact: true })).toHaveCSS('direction', 'ltr');
  });

  test('reduced motion shows the tooltip until the first touch', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await openWithFelafel(page);
    await expect(page.getByText('tap me', { exact: true })).toBeVisible();
    await grab(page);
    await expect(page.getByText('tap me')).toHaveCount(0);
  });

  for (const [corner, x, y] of [
    ['top left', 0, 0],
    ['top right', 120, 0],
    ['bottom left', 0, 400],
    ['bottom right', 120, 400],
  ] as const) {
    test(`the tooltip stays inside the viewport at the ${corner}`, async ({ page }) => {
      // In such a narrow frame, the tooltip is wider than the felafel.
      await page.setViewportSize({ width: 120, height: 400 });
      await stubPermission(page, 'granted');
      await openHost(page);
      await page.waitForTimeout(3000);
      await grab(page);
      await page.mouse.move(x, y, { steps: 10 });
      await page.waitForTimeout(100);
      await expectTooltipInside(page, 'tap me', 120, 400);
    });
  }
});

test.describe('the greeting', () => {
  test('shows for 2 s after a tap', async ({ page }) => {
    await openWithFelafel(page);
    await page.waitForTimeout(3000);
    await tap(page);
    const greeting = page.getByText(GREETING, { exact: true });
    await expect(greeting).toBeVisible();
    await page.waitForTimeout(1500);
    await expect(greeting).toBeVisible();
    await page.waitForTimeout(800);
    expect(await greeting.count()).toBe(0);
  });

  test('a second tap starts the 2 s again', async ({ page }) => {
    await openWithFelafel(page);
    await page.waitForTimeout(3000);
    await tap(page);
    await page.waitForTimeout(1300);
    await tap(page);
    await page.waitForTimeout(1300);
    const greeting = page.getByText(GREETING, { exact: true });
    expect(await greeting.count()).toBe(1);
    await expect(greeting).toHaveCount(0, { timeout: 1500 });
  });

  test('a drag does not show it', async ({ page }) => {
    await openWithFelafel(page);
    await page.waitForTimeout(3000);
    await grab(page);
    const { x, y } = await felafel(page);
    await page.mouse.move(x, y - 30, { steps: 5 });
    await page.mouse.move(x, y);
    await page.mouse.up();
    await page.waitForTimeout(200);
    expect(await page.getByText(GREETING).count()).toBe(0);
  });

  test('waits for the answer of the visitor', async ({ page }) => {
    await stubPermission(page, 'pending');
    await openHost(page);
    await page.waitForTimeout(3000);
    await tap(page);
    await page.waitForTimeout(200);
    await expect(page.getByText('tap me', { exact: true })).toBeVisible();
    expect(await page.getByText(GREETING).count()).toBe(0);
  });

  test('shows after the tap that starts the reduced motion', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await openWithFelafel(page);
    await tap(page);
    await expect(page.getByText(GREETING, { exact: true })).toBeVisible();
    await expect(page.getByText('tap me')).toHaveCount(0);
  });

  for (const [corner, beta, gamma] of [
    ['top left', -45, -60],
    ['top right', -45, 60],
    ['bottom left', 45, -60],
    ['bottom right', 45, 60],
  ] as const) {
    test(`stays inside the viewport at the ${corner}`, async ({ page }) => {
      await page.setViewportSize({ width: 390, height: 844 });
      await openWithFelafel(page);
      await turnPhone(page, beta, gamma);
      await page.waitForTimeout(4000);
      await tap(page);
      await expect(page.getByText(GREETING, { exact: true })).toBeVisible();
      const { x, y } = await felafel(page);
      expect(x < 60 || x > 330).toBe(true);
      expect(y < 60 || y > 784).toBe(true);
      await expectTooltipInside(page, GREETING, 390, 844);
    });
  }
});

test('the copy button of the demo page copies the snippet', async ({ context, page }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('/');
  await page.getByRole('button', { name: 'Copy' }).click();
  await expect(page.getByRole('button', { name: 'Copied' })).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
    '<script src="https://cmaster11.github.io/random-experiments/felafel-roller/felafel.js" async></script>',
  );
});
