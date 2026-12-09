import { readFileSync } from 'node:fs';
import AxeBuilder from '@axe-core/playwright';
import { test as base, expect, type Page } from '@playwright/test';
import { catalogSchema } from '../../src/lib/catalog';

export const products = catalogSchema.parse(JSON.parse(readFileSync(new URL('../../src/data/products.json', import.meta.url), 'utf8')));
export const ordered = [...products].sort((a, b) => a.order - b.order || a.id.localeCompare(b.id));

export const test = base.extend<{ browserHealth: void }>({
  browserHealth: [async ({ page, context }, use) => {
    // Keep automated visits out of the live analytics counter.
    await context.route('https://mc.yandex.ru/metrika/tag.js?id=114962712', (route) => route.fulfill({ contentType: 'application/javascript', body: '' }));
    await context.route('https://mc.yandex.ru/watch/114962712', (route) => route.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="1" height="1"/>' }));
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('response', (response) => {
      if (response.status() >= 400 && response.request().resourceType() !== 'document') {
        errors.push(`${response.status()} ${response.url()}`);
      }
    });
    await use();
    expect(errors, 'JavaScript errors or failed page assets').toEqual([]);
  }, { auto: true }],
});

export { expect };

export async function expectImagesLoaded(page: Page) {
  await page.locator('img').evaluateAll((images: HTMLImageElement[]) => images.forEach((image) => { image.loading = 'eager'; }));
  await expect.poll(() => page.locator('img').evaluateAll((images: HTMLImageElement[]) =>
    images.filter((image) => !image.complete || image.naturalWidth === 0).map((image) => image.src),
  ), { message: 'All product and brand images load', timeout: 15_000 }).toEqual([]);
}

export async function expectAccessible(page: Page) {
  const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
  expect(violations.map(({ id, nodes }) => ({ id, nodes: nodes.map(({ target, failureSummary }) => ({ target, failureSummary })) }))).toEqual([]);
}

export async function expectNoOverflow(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual((await page.evaluate(() => innerWidth)) + 1);
}
