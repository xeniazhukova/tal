import { test, expect, products, expectAccessible, expectImagesLoaded, expectNoOverflow } from './fixtures';
import { site } from '../../src/config/site';
import { categories } from '../../src/config/categories';

for (const product of products) {
  test(`${product.id}: details, photos, sizes, care, order state and accessibility`, async ({ page }) => {
    const response = await page.goto(`/products/${product.slug}/`);
    expect(response?.status()).toBe(200);
    await expect(page).toHaveTitle(`${product.name} · ${product.color} — Таль`);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(product.name);
    await expect(page.locator('.description')).toHaveText(product.description);
    await expect(page.locator('.product-specification')).toContainText(product.materials);
    await expect(page.locator('.product-specification')).toContainText(`Артикул: ${product.id}`);
    await expect(page.locator('.product-price')).toHaveText(new Intl.NumberFormat('ru-RU', { style: 'currency', currency: 'RUB', minimumFractionDigits: 0, maximumFractionDigits: 2 }).format(product.price / 100));
    const schema = JSON.parse((await page.locator('script[type="application/ld+json"]').textContent())!);
    const productData = schema['@graph'].find((node: { '@type': string }) => node['@type'] === 'Product');
    if (site.orderContact) {
      expect(productData.sku).toBe(product.id);
      expect(productData.description).toBe(product.description);
      expect(productData.color).toBe(product.color);
      expect(productData.material).toBe(product.materials);
      expect(productData.image).toEqual([await page.locator('meta[property="og:image"]').getAttribute('content')]);
      expect(productData.offers.price).toBe((product.price / 100).toFixed(2));
      expect(productData.offers.priceCurrency).toBe(product.currency);
      expect(productData.offers.availability).toBe(`https://schema.org/${product.variants.some((variant) => variant.available) ? 'InStock' : 'OutOfStock'}`);
    } else {
      expect(productData).toBeUndefined();
    }
    const imageUrl = new URL((await page.locator('meta[property="og:image"]').getAttribute('content'))!);
    expect(imageUrl.pathname).toBe(`/social/products/${product.slug}.jpg`);
    expect(imageUrl.searchParams.get('v')).toMatch(/\S+/);
    const dimensions = await page.evaluate(async (src) => {
      const image = new Image(); image.src = src; await image.decode();
      return [image.naturalWidth, image.naturalHeight];
    }, imageUrl.pathname + imageUrl.search);
    expect(dimensions).toEqual([1200, 630]);
    const breadcrumbs = schema['@graph'].find((node: { '@type': string }) => node['@type'] === 'BreadcrumbList').itemListElement;
    expect(breadcrumbs.at(-1).item).toBe(await page.locator('link[rel="canonical"]').getAttribute('href'));
    const category = categories.find((entry) => entry.productCategories.includes(product.category));
    if (category) await expect(page.getByRole('navigation', { name: 'Путь к украшению' }).getByRole('link', { name: category.name })).toHaveAttribute('href', `/${category.slug}/`);

    const thumbnails = page.locator('[data-thumbnail]');
    await expect(thumbnails).toHaveCount(product.images.length > 1 ? product.images.length : 0);
    for (let index = 0; index < product.images.length; index++) {
      if (product.images.length > 1) {
        await thumbnails.nth(index).click();
        await expect(thumbnails.nth(index)).toHaveAttribute('aria-pressed', 'true');
        await expect(page.locator('[data-gallery-status]')).toHaveText(`Фото ${index + 1} из ${product.images.length}`);
      }
      const visible = page.locator('[data-slide]:visible');
      await expect(visible).toHaveCount(1);
      await expect(visible.locator('img')).toHaveAttribute('alt', product.images[index]!.alt);
    }

    const hasSizing = Boolean(product.sizing) || product.variants.length > 1;
    if (hasSizing) {
      await expect(page.getByRole('radio', { name: 'Размеры', exact: true })).toBeChecked();
      await expect(page.getByRole('region', { name: 'Размеры', exact: true })).toBeVisible();
      if (product.sizing) await expect(page.locator('.sizing-description')).toHaveText(product.sizing);
    } else {
      await expect(page.getByRole('radio', { name: 'Размеры', exact: true })).toHaveCount(0);
    }
    if (product.variants.length > 1) {
      const sizes = page.locator('.sizes input');
      await expect(sizes).toHaveCount(product.variants.length);
      for (const variant of product.variants) {
        const radio = page.locator(`input[value="${variant.id}"]`);
        await expect(radio).toBeEnabled({ enabled: variant.available });
        if (variant.available) {
          await radio.check();
          await expect(radio).toBeChecked();
        }
      }
    } else {
      await expect(page.locator('.sizes')).toHaveCount(0);
    }
    await page.getByRole('radio', { name: 'Уход', exact: true }).check();
    await expect(page.getByRole('region', { name: 'Уход за украшением' })).toHaveText(product.care);
    await expect(page.getByRole('region', { name: 'Уход за украшением' })).toBeVisible();
    await expect(page.locator('.variants-panel')).toBeHidden();
    const available = product.variants.some((variant) => variant.available);
    if (available && site.orderContact) {
      await expect(page.getByRole('link', { name: 'Заказать', exact: true })).toHaveAttribute('href', site.orderContact);
    } else {
      await expect(page.getByRole('button', { name: available ? 'Заказать' : 'Нет в наличии', exact: true })).toBeDisabled();
    }
    await expect(page.locator('.related-grid article')).toHaveCount(Math.min(3, products.length - 1));
    await expect(page.locator(`.related-grid [data-product-id="${product.id}"]`)).toHaveCount(0);
    await expectImagesLoaded(page);
    await expectNoOverflow(page);
    await expectAccessible(page);
  });
}

test('gallery keyboard navigation wraps and supports Home and End', async ({ page }) => {
  const product = products.find((product) => product.images.length > 1)!;
  await page.goto(`/products/${product.slug}/`);
  const buttons = page.locator('[data-thumbnail]');
  await buttons.first().focus();
  for (const [key, index] of [['ArrowLeft', product.images.length - 1], ['ArrowRight', 0], ['End', product.images.length - 1], ['Home', 0], ['ArrowRight', 1]] as const) {
    await page.keyboard.press(key);
    await expect(buttons.nth(index)).toBeFocused();
    await expect(buttons.nth(index)).toHaveAttribute('aria-pressed', 'true');
  }
});
