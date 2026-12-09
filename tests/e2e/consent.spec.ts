import { test, expect, products, expectAccessible, expectNoOverflow } from './fixtures';
import type { Page } from '@playwright/test';

const storageKey = 'tal-analytics-consent-v1';
const tag = 'https://mc.yandex.ru/metrika/tag.js?id=114962712';

async function chooseAnalytics(page: Page, enabled: boolean) {
  await page.getByRole('button', { name: 'Настройки cookies', exact: true }).click();
  await page.getByRole('checkbox', { name: 'Разрешить аналитику', exact: true }).setChecked(enabled);
  await page.getByRole('button', { name: 'Сохранить настройки', exact: true }).click();
}

test('analytics stays off before a choice and after a remembered rejection', async ({ page }) => {
  const requests: string[] = [];
  page.on('request', (request) => { if (request.url().startsWith('https://mc.yandex.ru/')) requests.push(request.url()); });
  await page.goto('/');
  const banner = page.getByRole('region', { name: 'Cookies', exact: true });
  await expect(banner).toBeVisible();
  await expect(banner.getByRole('button')).toHaveCount(1);
  await expect(banner.getByRole('button', { name: 'Хорошо', exact: true })).toBeVisible();
  expect(requests).toEqual([]);
  await expect(page.locator(`script[src="${tag}"]`)).toHaveCount(0);
  await chooseAnalytics(page, false);
  await expect(banner).toBeHidden();
  const stored = await page.evaluate((key) => JSON.parse(localStorage.getItem(key)!), storageKey);
  expect(stored.choice).toBe('rejected');
  expect(stored.savedAt).toBeGreaterThan(0);
  await page.goto(`/products/${products[0]!.slug}/`);
  await expect(page.locator('[data-cookie-banner]')).toBeHidden();
  await page.reload();
  await expect(page.locator('[data-cookie-banner]')).toBeHidden();
  expect(requests).toEqual([]);
});

test('consent starts Metrica once and preserves its settings on subsequent pages', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Хорошо', exact: true }).click();
  const consent = await page.evaluate((key) => JSON.parse(localStorage.getItem(key)!), storageKey);
  for (const path of ['/', `/products/${products[0]!.slug}/`, '/this-page-does-not-exist/']) {
    await page.goto(path);
    await expect(page.locator('[data-cookie-banner]')).toBeHidden();
    await expect(page.locator('head > script[src="/metrika.js"]')).toHaveCount(1);
    await expect(page.locator(`script[src="${tag}"]`)).toHaveCount(1);
    const calls = await page.evaluate(() => {
      const { ym } = window as Window & { ym?: { a?: IArguments[] } };
      return { queued: ym?.a?.map((call) => Array.from(call)), referrer: document.referrer };
    });
    expect(calls.queued).toEqual([[114962712, 'init', {
      ssr: true, webvisor: true, clickmap: true, ecommerce: 'dataLayer',
      referrer: calls.referrer, url: page.url(), accurateTrackBounce: true, trackLinks: true,
    }]]);
  }
  const remembered = await page.evaluate((key) => JSON.parse(localStorage.getItem(key)!), storageKey);
  expect(remembered.choice).toBe(consent.choice);
  expect(remembered.savedAt).toBe(consent.savedAt);
  const settings = page.getByRole('button', { name: 'Настройки cookies', exact: true });
  await settings.click();
  await expect(page.getByRole('checkbox', { name: 'Разрешить аналитику', exact: true })).toBeChecked();
  await page.getByRole('button', { name: 'Сохранить настройки', exact: true }).click();
  await expect(settings).toBeFocused();
  expect(await page.evaluate(() => (window as Window & { ym?: { a?: IArguments[] } }).ym?.a?.length)).toBe(1);
});

test('footer settings allow acceptance after rejection and withdrawal stops the loaded counter', async ({ page }) => {
  const requests: string[] = [];
  page.on('request', (request) => { if (request.url() === tag) requests.push(request.url()); });
  await page.goto('/');
  await chooseAnalytics(page, false);
  const settings = page.getByRole('button', { name: 'Настройки cookies', exact: true });
  await settings.click();
  await expect(settings).toHaveAttribute('aria-expanded', 'true');
  const analytics = page.getByRole('checkbox', { name: 'Разрешить аналитику', exact: true });
  await expect(page.getByRole('button', { name: 'Закрыть настройки cookies', exact: true })).toBeFocused();
  await expect(analytics).not.toBeChecked();
  await analytics.check();
  await expect(page.locator(`script[src="${tag}"]`)).toHaveCount(0);
  await page.getByRole('button', { name: 'Сохранить настройки', exact: true }).click();
  await expect(page.locator(`script[src="${tag}"]`)).toHaveCount(1);
  expect(requests).toHaveLength(1);
  await page.evaluate(() => {
    const counter = window as Window & { ym?: (...args: unknown[]) => void };
    const original = counter.ym!;
    counter.ym = (...args) => {
      if (args[1] === 'destruct') sessionStorage.setItem('test-metrika-stopped', String(args[0]));
      original(...args);
    };
  });
  await settings.click();
  await expect(analytics).toBeChecked();
  await analytics.uncheck();
  const reloaded = page.waitForEvent('load');
  await page.getByRole('button', { name: 'Сохранить настройки', exact: true }).click();
  await reloaded;
  await expect(page.locator('[data-cookie-banner]')).toBeHidden();
  await expect(settings).toHaveAttribute('aria-expanded', 'false');
  await expect(page.locator(`script[src="${tag}"]`)).toHaveCount(0);
  expect(await page.evaluate(() => sessionStorage.getItem('test-metrika-stopped'))).toBe('114962712');
  expect(await page.evaluate(() => typeof (window as Window & { ym?: unknown }).ym)).toBe('undefined');
  await page.goto('/about/');
  expect(requests).toHaveLength(1);
});

test('expired, malformed, or unrecognized stored consent never enables analytics', async ({ page }) => {
  const requests: string[] = [];
  page.on('request', (request) => { if (request.url() === tag) requests.push(request.url()); });
  await page.goto('/');
  for (const value of [
    'invalid json', 'null',
    JSON.stringify({ choice: 'accepted' }),
    JSON.stringify({ choice: 'unknown', savedAt: Date.now() }),
    JSON.stringify({ choice: 'accepted', savedAt: Date.now() - 181 * 24 * 60 * 60 * 1000 }),
    JSON.stringify({ choice: 'accepted', savedAt: Date.now() + 24 * 60 * 60 * 1000 }),
  ]) {
    await page.evaluate(({ key, value }) => localStorage.setItem(key, value), { key: storageKey, value });
    await page.reload();
    await expect(page.getByRole('region', { name: 'Cookies', exact: true })).toBeVisible();
  }
  expect(requests).toEqual([]);
});

test('a choice still works for the current page when browser storage is unavailable', async ({ context, page }) => {
  await context.addInitScript(() => {
    Storage.prototype.getItem = () => { throw new DOMException('Storage blocked', 'SecurityError'); };
    Storage.prototype.setItem = () => { throw new DOMException('Storage blocked', 'SecurityError'); };
  });
  const requests: string[] = [];
  page.on('request', (request) => { if (request.url() === tag) requests.push(request.url()); });
  await page.goto('/');
  await expect(page.getByRole('region', { name: 'Cookies', exact: true })).toBeVisible();
  expect(requests).toEqual([]);
  await page.getByRole('button', { name: 'Хорошо', exact: true }).click();
  await expect(page.locator(`script[src="${tag}"]`)).toHaveCount(1);
  await page.getByRole('button', { name: 'Настройки cookies', exact: true }).click();
  await page.getByRole('checkbox', { name: 'Разрешить аналитику', exact: true }).uncheck();
  const reloaded = page.waitForEvent('load');
  await page.getByRole('button', { name: 'Сохранить настройки', exact: true }).click();
  await reloaded;
  await expect(page.getByRole('region', { name: 'Cookies', exact: true })).toBeVisible();
  await expect(page.locator(`script[src="${tag}"]`)).toHaveCount(0);
  expect(requests).toHaveLength(1);
});

test('withdrawing consent also stops analytics in another open tab', async ({ page, context }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Хорошо', exact: true }).click();
  await expect(page.locator(`script[src="${tag}"]`)).toHaveCount(1);
  const other = await context.newPage();
  await other.goto('/about/');
  await other.getByRole('button', { name: 'Настройки cookies', exact: true }).click();
  await other.getByRole('checkbox', { name: 'Разрешить аналитику', exact: true }).uncheck();
  const reloads = Promise.all([page.waitForEvent('load'), other.waitForEvent('load')]);
  await other.getByRole('button', { name: 'Сохранить настройки', exact: true }).click();
  await reloads;
  await expect(page.locator(`script[src="${tag}"]`)).toHaveCount(0);
  await expect(other.locator(`script[src="${tag}"]`)).toHaveCount(0);
  await expect(page.locator('[data-cookie-banner]')).toBeHidden();
  await other.close();
});

for (const blockRemoval of [false, true]) {
  test(`a failed storage write cannot restore consent when removal ${blockRemoval ? 'fails' : 'succeeds'}`, async ({ page, context }) => {
    const requests: string[] = [];
    page.on('request', (request) => { if (request.url() === tag) requests.push(request.url()); });
    await page.goto('/');
    await page.getByRole('button', { name: 'Хорошо', exact: true }).click();
    await page.reload();
    await expect(page.locator(`script[src="${tag}"]`)).toHaveCount(1);
    const loadsBeforeWithdrawal = requests.length;
    const blockConsentStorage = ({ blockRemoval }: { blockRemoval: boolean }) => {
      const key = 'tal-analytics-consent-v1';
      const setItem = Storage.prototype.setItem;
      const removeItem = Storage.prototype.removeItem;
      Storage.prototype.setItem = function (name, value) {
        if (name === key && value !== this.getItem(name)) throw new DOMException('Storage write blocked', 'SecurityError');
        return setItem.call(this, name, value);
      };
      Storage.prototype.removeItem = function (name) {
        if (name === key && blockRemoval) throw new DOMException('Storage removal blocked', 'SecurityError');
        return removeItem.call(this, name);
      };
    };
    await context.addInitScript(blockConsentStorage, { blockRemoval });
    await page.evaluate(blockConsentStorage, { blockRemoval });
    await page.getByRole('button', { name: 'Настройки cookies', exact: true }).click();
    await page.getByRole('checkbox', { name: 'Разрешить аналитику', exact: true }).uncheck();
    const reloaded = page.waitForEvent('load');
    await page.getByRole('button', { name: 'Сохранить настройки', exact: true }).click();
    await reloaded;
    await expect(page.locator(`script[src="${tag}"]`)).toHaveCount(0);
    await expect(page.getByRole('region', { name: 'Cookies', exact: true })).toBeVisible();
    const stored = await page.evaluate((key) => JSON.parse(localStorage.getItem(key)!), storageKey);
    expect(stored?.choice ?? null).toBe(blockRemoval ? 'accepted' : null);
    await page.goto('/about/');
    await expect(page.locator(`script[src="${tag}"]`)).toHaveCount(0);
    expect(requests).toHaveLength(loadsBeforeWithdrawal);
  });
}

test('banner is accessible, fits small screens, and keeps footer links reachable', async ({ page }) => {
  await page.goto('/about/');
  await expectAccessible(page);
  await expectNoOverflow(page);
  const desktopBounds = await page.locator('[data-cookie-banner]').boundingBox();
  expect(desktopBounds!.x).toBe(16);
  expect(desktopBounds!.width).toBeLessThanOrEqual(320);
  await page.setViewportSize({ width: 320, height: 640 });
  await expectNoOverflow(page);
  const banner = page.getByRole('region', { name: 'Cookies', exact: true });
  await expect(banner).toBeVisible();
  await expect(banner.getByRole('button')).toHaveCount(1);
  await expect(banner.getByRole('button', { name: 'Хорошо', exact: true })).toBeInViewport();
  await page.getByRole('contentinfo').getByRole('link', { name: 'Политика конфиденциальности', exact: true }).click();
  await expect(page).toHaveURL('/cookie-policy/');
  await expect(page.getByRole('region', { name: 'Cookies', exact: true })).toBeVisible();
  await expectAccessible(page);
});

test('settings open centered, contain keyboard focus, and close without saving edits', async ({ page, browserName }) => {
  await page.goto('/about/');
  const settings = page.getByRole('button', { name: 'Настройки cookies', exact: true });
  const dialog = page.getByRole('dialog', { name: 'Настройки cookies', exact: true });
  const analytics = dialog.getByRole('checkbox', { name: 'Разрешить аналитику', exact: true });
  await settings.click();
  await expect(dialog).toBeVisible();
  expect(await dialog.evaluate((element) => element.matches(':modal'))).toBe(true);
  await expect(page.locator('[data-cookie-banner]')).toBeHidden();
  await expect(dialog.getByRole('checkbox', { name: /Необходимые/ })).toBeChecked();
  await expect(dialog.getByRole('checkbox', { name: /Необходимые/ })).toBeDisabled();
  await expect(analytics).not.toBeChecked();
  const bounds = (await dialog.boundingBox())!;
  const viewport = page.viewportSize()!;
  expect(bounds.x + bounds.width / 2).toBeCloseTo(viewport.width / 2, 0);
  expect(bounds.y + bounds.height / 2).toBeCloseTo(viewport.height / 2, 0);
  expect(bounds.width).toBeLessThanOrEqual(viewport.width - 32);
  expect(bounds.height).toBeLessThanOrEqual(viewport.height - 32);
  await expectAccessible(page);
  await expectNoOverflow(page);
  await analytics.check();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(settings).toBeFocused();
  await expect(page.locator('[data-cookie-banner]')).toBeVisible();
  expect(await page.evaluate((key) => localStorage.getItem(key), storageKey)).toBeNull();

  await settings.click();
  await expect(analytics).not.toBeChecked();
  await dialog.getByRole('button', { name: 'Закрыть настройки cookies', exact: true }).click();
  await expect(dialog).toBeHidden();
  await expect(settings).toBeFocused();
  await settings.click();
  await page.mouse.click(1, 1);
  await expect(dialog).toBeHidden();

  await settings.click();
  for (let index = 0; index < 8; index++) {
    await page.keyboard.press(browserName === 'webkit' && process.platform === 'darwin' ? 'Alt+Tab' : 'Tab');
    expect(await dialog.evaluate((element) => element.contains(document.activeElement) || document.activeElement === document.body)).toBe(true);
  }
  await page.keyboard.press('Escape');
  await expect(settings).toBeFocused();
});

test('accepting all cookies in settings enables analytics and remembers the selection', async ({ page }) => {
  await page.goto('/');
  const settings = page.getByRole('button', { name: 'Настройки cookies', exact: true });
  await settings.click();
  const dialog = page.getByRole('dialog', { name: 'Настройки cookies', exact: true });
  await expect(dialog.getByRole('checkbox', { name: 'Разрешить аналитику', exact: true })).not.toBeChecked();
  await expect(page.locator(`script[src="${tag}"]`)).toHaveCount(0);
  await dialog.getByRole('button', { name: 'Принять все cookies', exact: true }).click();
  await expect(dialog).toBeHidden();
  await expect(settings).toBeFocused();
  await expect(page.locator(`script[src="${tag}"]`)).toHaveCount(1);
  await page.reload();
  await settings.click();
  await expect(dialog.getByRole('checkbox', { name: 'Разрешить аналитику', exact: true })).toBeChecked();
});
