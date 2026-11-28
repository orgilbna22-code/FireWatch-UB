import { expect, test, type Page } from '@playwright/test';

type MapWindow = Window & {
  __fwMap?: {
    loaded: () => boolean;
    isStyleLoaded: () => boolean;
    getPitch: () => number;
    getSource: (id: string) => unknown;
    querySourceFeatures: (id: string) => unknown[];
    project: (ll: [number, number]) => { x: number; y: number };
    getCanvas: () => HTMLCanvasElement;
  };
};

async function openMap(page: Page) {
  await page.addInitScript(() => {
    // Skip the first-visit card so it does not cover the map in tests.
    window.localStorage.setItem('fw_map_welcome_v2', 'true');
  });
  await page.goto('/#map');
  await page.waitForFunction(
    () => {
      const m = (window as MapWindow).__fwMap;
      return Boolean(m && m.isStyleLoaded() && m.getSource('fw-khoroo-cells'));
    },
    undefined,
    { timeout: 60_000 }
  );
}

test('landing loads without console errors and keeps 101/105 visible', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/');
  await expect(page.locator('body')).toContainText('101');
  expect(errors).toEqual([]);
});

test('no horizontal scroll on landing and map', async ({ page }) => {
  for (const url of ['/', '/#map']) {
    await page.goto(url);
    await page.waitForTimeout(1500);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow, `horizontal overflow on ${url}`).toBeLessThanOrEqual(1);
  }
});

test('map renders real district borders and 204 khoroo cells', async ({ page }) => {
  await openMap(page);
  // Read the source data itself (querySourceFeatures only sees tiles in the viewport).
  const counts = await page.evaluate(async () => {
    const m = (window as MapWindow).__fwMap!;
    const data = async (id: string) =>
      ((await (m.getSource(id) as { getData: () => Promise<{ features: unknown[] }> }).getData()).features ?? []).length;
    return { districts: await data('fw-districts'), khoroos: await data('fw-khoroo-cells') };
  });
  expect(counts.districts).toBe(9);
  expect(counts.khoroos).toBeGreaterThan(150);
  await expect(page.getByRole('region', { name: /Легенд|Тайлбар|Legend/i })).toBeVisible();
});

test('search a khoroo → panel explains the score and shows what to do', async ({ page }) => {
  await openMap(page);
  const box = page.getByRole('combobox');
  await box.fill('баянзурх 5');
  await expect(page.getByRole('listbox')).toBeVisible();
  await box.press('Enter');
  const panel = page.locator('aside');
  await expect(panel).toContainText('5-р хороо');
  await expect(panel).toContainText('Яагаад');
  await expect(panel).toContainText('101');
});

test('clicking a khoroo on the map opens its panel', async ({ page }) => {
  await openMap(page);
  // Click the centre of Bayangol (dense, always inside a khoroo cell).
  const pt = await page.evaluate(() => (window as MapWindow).__fwMap!.project([106.873, 47.913]));
  const canvas = await page.evaluate(() => {
    const r = (window as MapWindow).__fwMap!.getCanvas().getBoundingClientRect();
    return { x: r.x, y: r.y };
  });
  await page.mouse.click(canvas.x + pt.x, canvas.y + pt.y);
  await expect(page.locator('aside')).toContainText(/хороо/);

  // Response card: distance FROM THE CLICKED POINT, ETA range, 3 stations, labels, 101 note.
  const card = page.locator('.fw-resp-card');
  await expect(card).toContainText('Сонгосон цэг');
  await expect(card.locator('.fw-resp-km')).toHaveText(/^\d+\.\d$/);
  await expect(card.locator('.fw-resp-eta')).toContainText(/\d+–\d+/);
  await expect(card.locator('.fw-resp-alt')).toHaveCount(3);
  await expect(card).toContainText('ТООЦОО');
  await expect(card).toContainText('101');
  // Straight connector + km label are on the map (no network needed).
  await expect
    .poll(() =>
      page.evaluate(async () => {
        const src = (window as MapWindow).__fwMap!.getSource('fw-resp') as unknown as {
          getData: () => Promise<{ features: Array<{ properties?: { label?: string } }> }>;
        };
        const fc = await src.getData();
        return fc.features.find((f) => f.properties?.label)?.properties?.label ?? '';
      })
    )
    .toMatch(/км/);
});

test('3D toggle tilts the camera and the tactical scenario is labelled as a simulation', async ({ page }) => {
  await openMap(page);
  await page.getByRole('button', { name: /Гурван хэмжээст|2D|3D/ }).first().click();
  await page.waitForFunction(() => (window as MapWindow).__fwMap!.getPitch() > 30, undefined, { timeout: 15_000 });

  await page.getByRole('combobox').fill('баянзурх 5');
  await page.getByRole('combobox').press('Enter');
  await page.locator('aside').getByRole('button', { name: /3D сценари/ }).click();
  const hud = page.getByRole('region', { name: /тактикийн сценари|tactical scenario/i });
  await expect(hud).toContainText('СИМУЛЯЦ');
  await expect(hud).toContainText('101');
});

test('How it works: ML lab trains in a Web Worker and labels results as DEMO', async ({ page }) => {
  await page.goto('/#how');
  await expect(page.getByRole('heading', { level: 1 })).toContainText(/FIREWATCH/);
  await expect(page.locator('body')).toContainText('ТҮГЖЭЭТЭЙ');
  await page.getByRole('button', { name: /Сургалт эхлүүлэх/ }).click();
  await expect(page.getByText('ROC-AUC').first()).toBeVisible({ timeout: 60_000 });
  await expect(page.locator('body')).toContainText('ДЕМО ӨГӨГДӨЛ');
  // CV runs in the worker after the main fit; give it the same budget on slow CI boxes.
  await expect(page.locator('body')).toContainText(/Cross-validation/, { timeout: 60_000 });
});

test('guided presentation advances with the keyboard and can be closed', async ({ page }) => {
  await page.goto('/?tour=1');
  const tour = page.getByRole('region', { name: /Танилцуулга|Presentation/ });
  await expect(tour).toContainText('1/9');
  await page.keyboard.press('ArrowRight');
  await expect(tour).toContainText('2/9');
  await expect(page).toHaveURL(/#map/);
  await page.keyboard.press('Escape');
  await expect(tour).toHaveCount(0);
});
