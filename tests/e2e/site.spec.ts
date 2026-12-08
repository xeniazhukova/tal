import { test, expect, products, expectAccessible, expectImagesLoaded, expectNoOverflow } from './fixtures';
import { site } from '../../src/config/site';
import { categories } from '../../src/config/categories';

const siteUrl = process.env.TEST_SITE_URL || 'https://talstudio.cc';

const informationPages = [
  { path: '/contacts/', title: 'Контакты' },
  { path: '/delivery/', title: 'Доставка' },
  { path: '/returns/', title: 'Обмен и возврат' },
  { path: '/care/', title: 'Рекомендации по уходу' },
  { path: '/oferta/', title: 'Информация о каталоге' },
  { path: '/cookie-policy/', title: 'Политика конфиденциальности' },
];

test('about page, header and footer links work as configured', async ({ page }) => {
  await page.goto('/about/');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('О Таль');
  await expect(page.locator('.about-copy h1')).toHaveCount(0);
  await expect(page.locator('.header-inner .main-nav').getByRole('link', { name: 'О Таль', includeHidden: true })).toHaveAttribute('aria-current', 'page');
  await expect(page.getByRole('button', { name: /Корзина/, includeHidden: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: /Вход/, includeHidden: true })).toHaveCount(0);
  await expect(page.locator('#contacts')).toHaveCount(site.orderContact ? 1 : 0);
  await expect(page.locator('a[href=""]')).toHaveCount(0);
  await expectImagesLoaded(page);
  await expectNoOverflow(page);
  await expectAccessible(page);
  await expect(page.getByRole('link', { name: 'Материалы и уход' })).toHaveCount(0);
  await expect(page.getByRole('contentinfo').getByRole('link', { name: site.emails.support })).toHaveAttribute('href', `mailto:${site.emails.support}`);
  await page.getByRole('contentinfo').getByRole('link', { name: 'Контакты', exact: true }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Контакты');
  await page.getByRole('contentinfo').getByRole('link', { name: 'Браслеты', exact: true }).click();
  await expect(page).toHaveURL('/bracelets/');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Браслеты');
  await expect(page.locator('[data-product-grid] article:visible')).toHaveCount(products.filter((product) => product.category === 'Браслет').length);
});

for (const { path, title } of informationPages) {
  test(`footer opens information page: ${path}`, async ({ page }) => {
    await page.goto('/about/');
    await page.getByRole('contentinfo').getByRole('link', { name: title, exact: true }).click();
    await expect(page).toHaveURL(path);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(title);
    await expect(page.locator('a[href=""], a[href="#"]')).toHaveCount(0);
    await expect(page.locator('a[href*="vivalavika"]')).toHaveCount(0);
    const main = page.getByRole('main');
    await expect(main.getByRole('link', { name: 'Написать в мессенджер', exact: false })).toHaveCount(site.orderContact && ['/contacts/', '/returns/'].includes(path) ? 1 : 0);
    if (['/contacts/', '/returns/', '/cookie-policy/'].includes(path)) {
      await expect(main.getByRole('link', { name: site.emails.support })).toHaveAttribute('href', `mailto:${site.emails.support}`);
    }
    await expectNoOverflow(page);
    await expectAccessible(page);
  });
}

test('former data policy redirects to the shared privacy policy', async ({ page }) => {
  await page.goto('/privat-policy/');
  await expect(page).toHaveURL('/cookie-policy/');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Политика конфиденциальности');
  const footer = page.getByRole('contentinfo');
  await expect(footer.locator('a[href="/privat-policy/"]')).toHaveCount(0);
  await expect(footer.getByRole('link', { name: 'Политика конфиденциальности', exact: true })).toHaveCount(1);
});

test('mobile menu opens, keeps background controls inert, cancels and navigates to a category', async ({ page, browserName }) => {
  test.skip(page.viewportSize()!.width >= 900, 'Mobile navigation is hidden on desktop');
  await page.goto('/');
  const trigger = page.getByRole('button', { name: 'Открыть меню' });
  const dialog = page.getByRole('dialog', { name: 'Навигация по сайту' });
  await trigger.click();
  await expect(trigger).toHaveAttribute('aria-expanded', 'true');
  await expect(page.getByRole('button', { name: 'Закрыть меню' })).toBeFocused();
  for (let index = 0; index < 8; index++) {
    await page.keyboard.press(browserName === 'webkit' && process.platform === 'darwin' ? 'Alt+Tab' : 'Tab');
    // Native dialogs may move focus to browser chrome between tab cycles.
    expect(await dialog.evaluate((element) => element.contains(document.activeElement) || document.activeElement === document.body)).toBe(true);
  }
  await expectAccessible(page);
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(trigger).toBeFocused();
  await expect(trigger).toHaveAttribute('aria-expanded', 'false');
  await trigger.click();
  await page.getByRole('button', { name: 'Закрыть меню' }).click();
  await expect(dialog).toBeHidden();
  await trigger.click();
  await dialog.getByRole('link', { name: 'Серьги', exact: true }).click();
  await expect(dialog).toBeHidden();
  await expect(page).toHaveURL('/earrings/');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Серьги');
  const earrings = products.filter((product) => ['Серьги', 'Моносерьга', 'Клипса'].includes(product.category));
  await expect(page.locator('[data-product-grid] article:visible')).toHaveCount(earrings.length);
});

test('skip link moves keyboard focus to the main content', async ({ page, browserName }) => {
  await page.goto('/');
  // macOS Safari uses Option+Tab to include links in keyboard navigation.
  await page.keyboard.press(browserName === 'webkit' && process.platform === 'darwin' ? 'Alt+Tab' : 'Tab');
  const skip = page.getByRole('link', { name: 'Перейти к содержимому' });
  await expect(skip).toBeFocused();
  await skip.press('Enter');
  await expect(page.getByRole('main')).toBeFocused();
});

test('search from a product navigates to the filtered collection', async ({ page }) => {
  await page.goto(`/products/${products[0]!.slug}/`);
  await page.locator('header-search summary').click();
  await page.getByRole('searchbox').fill('браслет');
  await page.getByRole('searchbox').press('Enter');
  await expect(page).toHaveURL(/\/\?q=.*#collection$/);
  await expect(page.locator('[data-query-label]')).toHaveText('Поиск: браслет');
});

test('unknown routes return a real 404 with a working recovery link', async ({ page }) => {
  const response = await page.goto('/this-page-does-not-exist/');
  expect(response?.status()).toBe(404);
  await expect(page.getByRole('heading', { level: 1 })).toContainText('ничего нет');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', 'noindex, nofollow');
  await expect(page.locator('link[rel="canonical"]')).toHaveCount(0);
  await expectNoOverflow(page);
  await expectAccessible(page);
  await page.getByRole('link', { name: 'Посмотреть украшения' }).click();
  await expect(page.locator('[data-product-grid] article:visible')).toHaveCount(products.length);
});

test('robots, sitemap and favicon match build configuration', async ({ request }) => {
  const robots = await request.get('/robots.txt');
  expect(robots.status()).toBe(200);
  expect(robots.headers()['content-type']).toContain('text/plain');
  expect(await robots.text()).toContain(site.demo ? 'Disallow: /' : 'Allow: /');
  expect((await robots.text()).includes(`Sitemap: ${new URL('/sitemap.xml', siteUrl)}`)).toBe(!site.demo);
  const sitemap = await request.get('/sitemap.xml');
  expect(sitemap.status()).toBe(200);
  expect(sitemap.headers()['content-type']).toMatch(/^(application|text)\/xml(?:;|$)/);
  const xml = await sitemap.text();
  const locations = [...xml.matchAll(/<loc>(.*?)<\/loc>/g)].map((match) => match[1]);
  expect(locations.sort()).toEqual(site.demo ? [] : ['/', '/about/', ...informationPages.map(({ path }) => path), ...categories.map(({ slug }) => `/${slug}/`), ...products.map((product) => `/products/${product.slug}/`)].map((path) => new URL(path, siteUrl).href).sort());
  expect(xml).not.toContain('/404');
  const favicon = await request.get('/favicon.svg');
  expect(favicon.status()).toBe(200);
  expect(favicon.headers()['content-type']).toContain('image/svg+xml');
  for (const [path, width, height] of [['/favicon-32.png', 32, 32], ['/apple-touch-icon.png', 180, 180], ['/images/tal-logo.png', 512, 512], ['/images/tal-social.png', 1200, 630]] as const) {
    const image = await request.get(path);
    expect(image.status()).toBe(200);
    expect(image.headers()['content-type']).toContain('image/png');
    const body = await image.body();
    expect(body.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a');
    expect(body.readUInt32BE(16)).toBe(width);
    expect(body.readUInt32BE(20)).toBe(height);
  }
});

for (const path of ['/', '/about/', ...informationPages.map(({ path }) => path), ...categories.map(({ slug }) => `/${slug}/`), `/products/${products[0]!.slug}/`]) {
  test(`metadata respects SITE_URL: ${path}`, async ({ page, request }) => {
    await page.goto(path);
    await expect(page.locator('script:not([src]):not([type="application/ld+json"])'), 'CSP requires executable scripts to be external files').toHaveCount(0);
    await expect(page.locator('html')).toHaveAttribute('lang', 'ru');
    await expect(page.locator('meta[name="description"]')).toHaveAttribute('content', /\S+/);
    await expect(page.locator('meta[property="og:title"]')).toHaveAttribute('content', await page.title());
    await expect(page.locator('meta[property="og:description"]')).toHaveAttribute('content', (await page.locator('meta[name="description"]').getAttribute('content'))!);
    await expect(page.locator('meta[name="robots"]')).toHaveCount(site.demo ? 1 : 0);
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', new URL(path, siteUrl).href);
    await expect(page.locator('meta[property="og:url"]')).toHaveAttribute('content', new URL(path, siteUrl).href);
    const image = new URL((await page.locator('meta[property="og:image"]').getAttribute('content'))!);
    expect(image.origin).toBe(new URL(siteUrl).origin);
    const imageResponse = await request.get(image.pathname + image.search);
    expect(imageResponse.status()).toBe(200);
    expect(imageResponse.headers()['content-type']).toMatch(/^image\/(png|jpeg)/);
    await expect(page.locator('meta[name="twitter:image"]')).toHaveAttribute('content', image.href);
    await expect(page.locator('meta[property="og:image:alt"]')).toHaveAttribute('content', /\S+/);
    await expect(page.locator('meta[property="og:image:width"]')).toHaveAttribute('content', /^\d+$/);
    await expect(page.locator('meta[property="og:image:height"]')).toHaveAttribute('content', /^\d+$/);
    if (!path.startsWith('/products/')) expect(image.pathname).toBe('/images/tal-social.png');
    const schema = JSON.parse((await page.locator('script[type="application/ld+json"]').textContent())!);
    expect(schema['@context']).toBe('https://schema.org');
    const organization = schema['@graph'].find((node: { '@type': string }) => node['@type'] === 'Organization');
    expect(organization.name).toBe(site.name);
    expect(organization.logo.url).toBe(new URL('/images/tal-logo.png', siteUrl).href);
  });
}

test('filter URLs canonicalize to their collection and category search reaches the whole catalog', async ({ page }) => {
  for (const path of ['/', '/rings/']) {
    await page.goto(`${path}?q=кольцо&sort=price-desc`);
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', new URL(path, siteUrl).href);
    await expect(page.locator('meta[property="og:url"]')).toHaveAttribute('content', new URL(path, siteUrl).href);
  }
  await page.locator('header-search summary').click();
  await page.getByRole('searchbox').fill('браслет');
  await page.getByRole('searchbox').press('Enter');
  await expect(page).toHaveURL(/\/\?q=.*#collection$/);
  await expect(page.locator('[data-product-grid] article:visible')).toHaveCount(products.filter((product) => product.category === 'Браслет').length);
});

test('small screens and zoom-sized viewports keep content inside the page', async ({ page }) => {
  for (const width of [320, 768, 900, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    for (const path of ['/', '/about/', ...informationPages.map(({ path }) => path), `/products/${products[0]!.slug}/`]) {
      await page.goto(path);
      await expectNoOverflow(page);
    }
  }
});
