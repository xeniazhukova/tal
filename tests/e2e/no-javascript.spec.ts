import { test, expect, products } from './fixtures';

test.use({ javaScriptEnabled: false });

test('catalog and native navigation remain usable without JavaScript', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('[data-product-grid] article')).toHaveCount(products.length);
  await expect(page.getByRole('button', { name: 'Фильтровать' })).toBeHidden();
  await expect(page.getByRole('button', { name: 'Открыть меню' })).toBeHidden();
  await expect(page.getByRole('navigation', { name: 'Основная навигация' })).toBeVisible();
  const card = page.locator('[data-product-grid] article').first();
  await expect(card.locator('[data-card-controls]')).toBeHidden();
  const href = await card.locator('.photo-link').getAttribute('href');
  await card.locator('.photo-link').click();
  await expect(page).toHaveURL(href!);
  await page.getByRole('navigation', { name: 'Основная навигация' }).getByRole('link', { name: 'Каталог' }).click();
  await expect(page).toHaveURL('/#collection');
  await expect(page.locator('[data-product-grid] article')).toHaveCount(products.length);
});

test('product photos, care and size selection work without JavaScript', async ({ page }) => {
  const product = products.find((product) => product.variants.length > 1)!;
  await page.goto(`/products/${product.slug}/`);
  await expect(page.locator('[data-slide]:visible')).toHaveCount(product.images.length);
  await expect(page.locator('[data-gallery-controls]')).toBeHidden();
  await expect(page.getByRole('region', { name: 'Размеры', exact: true })).toBeVisible();
  await page.locator(`input[value="${product.variants[1]!.id}"]`).check();
  await expect(page.locator(`input[value="${product.variants[1]!.id}"]`)).toBeChecked();
  await page.getByRole('radio', { name: 'Уход', exact: true }).check();
  await expect(page.getByRole('region', { name: 'Уход за украшением' })).toHaveText(product.care);
  await expect(page.getByRole('region', { name: 'Размеры', exact: true })).toBeHidden();
});
