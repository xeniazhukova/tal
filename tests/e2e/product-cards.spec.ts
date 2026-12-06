import { test, expect, ordered, expectAccessible, expectNoOverflow } from './fixtures';
import type { CDPSession, Page } from '@playwright/test';

async function swipe(cdp: CDPSession, page: Page, x: number, y: number, dx: number, dy: number) {
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
  for (let step = 1; step <= 8; step++) {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x + dx * step / 8, y: y + dy * step / 8 }] });
    await page.waitForTimeout(16);
  }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
}

test('card photos support keyboard navigation, boundaries and independent progress', async ({ page }) => {
  await page.goto('/');
  const cards = page.locator('[data-product-grid] article');
  const card = cards.first();
  const link = card.locator('.photo-link');
  const count = ordered[0]!.images.length;
  await expect(card.locator('.card-image')).toHaveCount(count);
  await link.focus();
  await link.press('ArrowRight');
  await expect(card.locator('[data-card-status]')).toHaveText(`Фото 2 из ${count}`);
  await expect(cards.nth(1).locator('[data-card-status]')).toHaveText(`Фото 1 из ${ordered[1]!.images.length}`);
  await expect.poll(() => card.locator('.photo-progress span').evaluate((thumb) => {
    const track = thumb.parentElement!.getBoundingClientRect();
    return Math.round((thumb.getBoundingClientRect().left - track.left) / thumb.getBoundingClientRect().width);
  })).toBe(1);
  await link.press('End');
  await expect(card.locator('[data-card-status]')).toHaveText(`Фото ${count} из ${count}`);
  await expect(card.locator('[data-card-next]')).toBeDisabled();
  await link.press('ArrowRight');
  await expect(card.locator('[data-card-status]')).toHaveText(`Фото ${count} из ${count}`);
  await link.press('Home');
  await expect(card.locator('[data-card-status]')).toHaveText(`Фото 1 из ${count}`);
  await expect(card.locator('[data-card-previous]')).toBeDisabled();
  await link.press('ArrowLeft');
  await expect(card.locator('[data-card-status]')).toHaveText(`Фото 1 из ${count}`);
  await expectAccessible(page);
  await expectNoOverflow(page);
});

test('desktop hover arrows and horizontal wheel browse photos without opening the product', async ({ page, isMobile }) => {
  test.skip(isMobile, 'Touch devices use swipes instead of hover arrows');
  await page.goto('/');
  const card = page.locator('[data-product-grid] article').first();
  const link = card.locator('.photo-link');
  const count = ordered[0]!.images.length;
  await link.hover();
  await expect(card.locator('[data-card-controls]')).toHaveCSS('opacity', '1');
  await card.getByRole('button', { name: 'Следующее фото' }).click();
  await expect(card.locator('[data-card-status]')).toHaveText(`Фото 2 из ${count}`);
  await card.getByRole('button', { name: 'Предыдущее фото' }).click();
  await expect(card.locator('[data-card-status]')).toHaveText(`Фото 1 из ${count}`);
  await expect.poll(() => link.evaluate((element) => element.scrollLeft)).toBe(0);
  await link.hover();
  await page.mouse.wheel((await link.boundingBox())!.width * 0.9, 0);
  await expect(card.locator('[data-card-status]')).toHaveText(`Фото 2 из ${count}`);
  await expect(page).toHaveURL('/');
});

test('rapid keyboard and arrow commands use the requested photo rather than the animation position', async ({ page, isMobile }) => {
  await page.goto('/');
  const card = page.locator('[data-product-grid] article').first();
  const link = card.locator('.photo-link');
  const count = ordered[0]!.images.length;
  await link.focus();
  for (let index = 1; index < count; index++) await page.keyboard.press('ArrowRight');
  await expect(card.locator('[data-card-status]')).toHaveText(`Фото ${count} из ${count}`);
  await expect.poll(() => link.evaluate((element) => Math.abs(element.querySelector('img:last-child')!.getBoundingClientRect().left - element.getBoundingClientRect().left))).toBeLessThan(1);
  for (let index = 1; index < count; index++) await page.keyboard.press('ArrowLeft');
  await expect.poll(() => link.evaluate((element) => element.scrollLeft)).toBe(0);
  for (const key of ['ArrowRight', 'ArrowRight', 'ArrowLeft']) await page.keyboard.press(key);
  await expect(card.locator('[data-card-status]')).toHaveText(`Фото 2 из ${count}`);
  await expect.poll(() => link.evaluate((element) => Math.abs(element.scrollLeft - element.getBoundingClientRect().width))).toBeLessThan(1);
  if (!isMobile) {
    await link.press('Home');
    await expect.poll(() => link.evaluate((element) => element.scrollLeft)).toBe(0);
    await card.hover();
    await card.getByRole('button', { name: 'Следующее фото' }).click({ clickCount: count - 1 });
    await expect(card.locator('[data-card-status]')).toHaveText(`Фото ${count} из ${count}`);
  }
});

test('mouse drags snap one photo and only a subsequent normal click opens the product', async ({ page, isMobile }) => {
  test.skip(isMobile, 'Mouse dragging is tested on desktop browsers');
  await page.goto('/');
  const card = page.locator('[data-product-grid] article').first();
  const link = card.locator('.photo-link');
  await link.scrollIntoViewIfNeeded();
  const box = (await link.boundingBox())!;
  await page.mouse.move(box.x + box.width * 0.8, box.y + box.height * 0.5);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.8 - 12, box.y + box.height * 0.5, { steps: 3 });
  await page.mouse.up();
  await expect.poll(() => link.evaluate((element) => element.scrollLeft)).toBe(0);
  await expect(page).toHaveURL('/');
  await page.mouse.move(box.x + box.width * 0.8, box.y + box.height * 0.5);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.15, box.y + box.height * 0.5, { steps: 10 });
  await page.mouse.up();
  await expect(card.locator('[data-card-status]')).toHaveText(`Фото 2 из ${ordered[0]!.images.length}`);
  await expect.poll(() => link.evaluate((element) => Math.abs(element.scrollLeft - element.clientWidth))).toBeLessThan(2);
  await expect(page).toHaveURL('/');
  await link.click();
  await expect(page).toHaveURL(`/products/${ordered[0]!.slug}/`);
});

test('short diagonal drags settle from the release position without snapping backward', async ({ page }) => {
  await page.goto('/');
  const card = page.locator('[data-product-grid] article').first();
  const link = card.locator('.photo-link');
  await link.scrollIntoViewIfNeeded();
  const box = (await link.boundingBox())!;
  await link.evaluate((element) => {
    element.addEventListener('pointerup', () => { element.dataset.releaseLeft = String(element.scrollLeft); });
  });
  const x = box.x + box.width * 0.6;
  const y = box.y + box.height * 0.5;
  for (const [direction, photo] of [[-1, 2], [1, 1]] as const) {
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + direction * 28, y + 8, { steps: 4 });
    const beforeRelease = await link.evaluate((element) => element.scrollLeft);
    await page.mouse.up();
    expect(direction * (Number(await link.getAttribute('data-release-left')) - beforeRelease)).toBeLessThan(2);
    await expect(card.locator('[data-card-status]')).toHaveText(`Фото ${photo} из ${ordered[0]!.images.length}`);
    await expect.poll(() => link.evaluate((element, photo) => Math.abs(element.scrollLeft - (photo - 1) * element.getBoundingClientRect().width), photo)).toBeLessThan(2);
    await expect(page).toHaveURL('/');
  }
});

test('selected card photos survive sorting, hiding, revealing and resizing without duplicate handlers', async ({ page }) => {
  await page.goto('/');
  const product = ordered[0]!;
  const card = page.locator(`[data-product-grid] [data-product-id="${product.id}"]`);
  const link = card.locator('.photo-link');
  await link.press('ArrowRight');
  await expect(card.locator('[data-card-status]')).toHaveText(`Фото 2 из ${product.images.length}`);
  await page.getByRole('button', { name: 'Фильтровать' }).click();
  const dialog = page.getByRole('dialog', { name: 'Фильтры и сортировка' });
  await dialog.getByRole('combobox').selectOption('price-desc');
  await dialog.getByRole('button', { name: 'Применить' }).click();
  await expect(card.locator('[data-card-status]')).toHaveText(`Фото 2 из ${product.images.length}`);
  await page.locator('header-search summary').click();
  await page.getByRole('searchbox').fill('несуществующее-украшение-123');
  await page.getByRole('searchbox').press('Enter');
  await expect(card).toBeHidden();
  await page.locator('[data-clear]').click();
  await expect(card).toBeVisible();
  await page.setViewportSize({ width: 768, height: 900 });
  await expect.poll(() => link.evaluate((element) => Math.abs(element.scrollLeft - element.clientWidth))).toBeLessThan(2);
  await link.press('ArrowRight');
  await expect(card.locator('[data-card-status]')).toHaveText(`Фото 3 из ${product.images.length}`);
});

test('related cards browse independently of the large product gallery with reduced motion', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(`/products/${ordered[0]!.slug}/`);
  const card = page.locator('.related-grid article').first();
  const count = await card.locator('.card-image').count();
  await card.locator('.photo-link').press('End');
  await expect(card.locator('[data-card-status]')).toHaveText(`Фото ${count} из ${count}`);
  await expect(page.locator('[data-gallery-status]')).toHaveText(`Фото 1 из ${ordered[0]!.images.length}`);
  await expect.poll(() => card.locator('.photo-link').evaluate((element) => Math.abs(element.querySelector('img:last-child')!.getBoundingClientRect().left - element.getBoundingClientRect().left))).toBeLessThan(1);
  await expectAccessible(page);
  await expectNoOverflow(page);
});

test('card swipes use native touch scrolling while vertical scrolling and pinch zoom remain available', async ({ page, browserName, isMobile }) => {
  test.skip(browserName !== 'chromium' || !isMobile, 'Trusted touch gestures use the mobile Chromium protocol');
  await page.goto('/');
  const card = page.locator('[data-product-grid] article').first();
  const link = card.locator('.photo-link');
  await link.scrollIntoViewIfNeeded();
  await link.evaluate((element) => {
    element.addEventListener('pointercancel', (event) => {
      if (event instanceof PointerEvent && event.pointerType === 'touch') element.dataset.nativePan = 'true';
    });
  });
  await expect(card.locator('[data-card-next]')).toBeHidden();
  await expect(card.locator('.photo-progress')).toBeVisible();
  const box = (await link.boundingBox())!;
  const cdp = await page.context().newCDPSession(page);
  try {
    await swipe(cdp, page, box.x + box.width * 0.8, box.y + box.height * 0.5, -28, 8);
    await expect(card.locator('[data-card-status]')).toHaveText(`Фото 2 из ${ordered[0]!.images.length}`);
    await expect(link).toHaveAttribute('data-native-pan', 'true');
    await expect.poll(() => link.evaluate((element) => Math.abs(element.scrollLeft - element.clientWidth))).toBeLessThan(2);
    const before = await page.evaluate(() => scrollY);
    await swipe(cdp, page, box.x + box.width * 0.5, box.y + box.height * 0.7, 0, -100);
    await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(before + 30);
    await expect(card.locator('[data-card-status]')).toHaveText(`Фото 2 из ${ordered[0]!.images.length}`);
    await expect(page).toHaveURL('/');
    await link.scrollIntoViewIfNeeded();
    const zoomBox = (await link.boundingBox())!;
    await cdp.send('Input.synthesizePinchGesture', { x: zoomBox.x + zoomBox.width / 2, y: zoomBox.y + zoomBox.height / 2, scaleFactor: 1.6, relativeSpeed: 800, gestureSourceType: 'touch' });
    await expect.poll(() => page.evaluate(() => visualViewport?.scale ?? 1)).toBeGreaterThan(1.3);
    await expect(card.locator('[data-card-status]')).toHaveText(`Фото 2 из ${ordered[0]!.images.length}`);
  } finally {
    await cdp.detach();
  }
});

test('long native touch drags cross photos, snap in both directions and allow a subsequent tap', async ({ page, browserName, isMobile }) => {
  test.skip(browserName !== 'chromium' || !isMobile, 'Trusted touch gestures use the mobile Chromium protocol');
  await page.goto('/');
  const cards = page.locator('[data-product-grid] article');
  const card = cards.nth(1);
  const link = card.locator('.photo-link');
  await link.scrollIntoViewIfNeeded();
  const box = (await link.boundingBox())!;
  const cdp = await page.context().newCDPSession(page);
  const forwardPhoto = Math.min(3, ordered[1]!.images.length);
  const backwardPhoto = Math.max(1, ordered[0]!.images.length - 2);
  try {
    await swipe(cdp, page, box.x + box.width * 0.9, box.y + box.height * 0.5, -box.width * 1.6, 0);
    await expect(card.locator('[data-card-status]')).toHaveText(`Фото ${forwardPhoto} из ${ordered[1]!.images.length}`);
    await expect.poll(() => link.evaluate((element, photo) => Math.abs(element.scrollLeft - (photo - 1) * element.getBoundingClientRect().width), forwardPhoto)).toBeLessThan(1);
    const first = cards.first();
    const firstLink = first.locator('.photo-link');
    await firstLink.press('End');
    await expect(first.locator('[data-card-status]')).toHaveText(`Фото ${ordered[0]!.images.length} из ${ordered[0]!.images.length}`);
    await expect.poll(() => firstLink.evaluate((element) => Math.abs(element.querySelector('img:last-child')!.getBoundingClientRect().left - element.getBoundingClientRect().left))).toBeLessThan(1);
    const firstBox = (await firstLink.boundingBox())!;
    await swipe(cdp, page, firstBox.x + firstBox.width * 0.1, firstBox.y + firstBox.height * 0.5, firstBox.width * 1.6, 0);
    await expect(first.locator('[data-card-status]')).toHaveText(`Фото ${backwardPhoto} из ${ordered[0]!.images.length}`);
    await expect.poll(() => firstLink.evaluate((element, photo) => Math.abs(element.scrollLeft - (photo - 1) * element.getBoundingClientRect().width), backwardPhoto)).toBeLessThan(1);
    await expect(page).toHaveURL('/');
    await firstLink.tap();
    await expect(page).toHaveURL(`/products/${ordered[0]!.slug}/`);
  } finally {
    await cdp.detach();
  }
});
