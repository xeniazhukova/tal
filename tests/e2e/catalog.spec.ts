import { test, expect, products, ordered, expectAccessible, expectImagesLoaded, expectNoOverflow } from './fixtures';

test('initial catalog keeps server-rendered product images attached', async ({ page }) => {
  await page.addInitScript(() => {
    const removed: (string | null)[] = [];
    Reflect.set(window, '__talRemovedInitialCards', removed);
    new MutationObserver((records) => {
      for (const record of records) {
        for (const node of record.removedNodes) {
          if (node instanceof Element && node.matches('[data-product-id]')) removed.push(node.getAttribute('data-product-id'));
        }
      }
    }).observe(document, { childList: true, subtree: true });
  });
  await page.goto('/');
  await page.waitForFunction(() => customElements.get('catalog-collection'));
  expect(await page.evaluate(() => Reflect.get(window, '__talRemovedInitialCards'))).toEqual([]);
});

test('catalog renders all products, correct prices, links and responsive columns', async ({ page }) => {
  await page.goto('/');
  const cards = page.locator('[data-product-grid] [data-product-id]');
  await expect(cards).toHaveCount(products.length);
  await expect(page.getByRole('status').first()).toHaveText(`Украшений: ${products.length}`);
  expect(await cards.evaluateAll((elements) => elements.map((element) => element.getAttribute('data-product-id')))).toEqual(ordered.map((product) => product.id));
  for (const product of products) {
    const card = page.locator(`[data-product-grid] [data-product-id="${product.id}"]`);
    await expect(card.getByRole('heading')).toHaveText(product.name);
    await expect(card.locator('.price')).toHaveText(new Intl.NumberFormat('ru-RU', { style: 'currency', currency: 'RUB', maximumFractionDigits: 2, minimumFractionDigits: 0 }).format(product.price / 100));
    for (const link of await card.getByRole('link').all()) await expect(link).toHaveAttribute('href', `/products/${product.slug}/`);
  }
  const columns = await page.locator('[data-product-grid]').evaluate((grid) => getComputedStyle(grid).gridTemplateColumns.split(' ').length);
  expect(columns).toBe(page.viewportSize()!.width >= 900 ? 3 : 2);
  await expectImagesLoaded(page);
  await expectNoOverflow(page);
  await expectAccessible(page);
  await cards.first().getByRole('link').first().click();
  await expect(page).toHaveURL(`/products/${ordered[0]!.slug}/`);
});

test('search submits, persists on reload, handles no results, and clears', async ({ page }) => {
  await page.goto('/?utm_source=test');
  await page.locator('header-search summary').click();
  const search = page.getByRole('searchbox', { name: 'Поиск украшений' });
  await expect(search).toBeFocused();
  await search.fill('  СЕРЬГИ зеленый  ');
  await search.press('Enter');
  await expect(page.locator('[data-query-label]')).toHaveText('Поиск: СЕРЬГИ зеленый');
  await expect(page.locator('[data-product-grid] article:visible')).toHaveCount(1);
  await expect(page.locator('[data-product-grid] article:visible')).toHaveAttribute('data-product-id', products.find((product) => product.category === 'Серьги' && product.color === 'Зелёный')!.id);
  expect(new URL(page.url()).searchParams.get('utm_source')).toBe('test');
  await page.reload();
  await expect(page.locator('[data-product-grid] article:visible')).toHaveCount(1);
  await page.locator('header-search summary').click();
  await expect(search).toHaveValue('СЕРЬГИ зеленый');
  await search.fill('несуществующее-украшение-123');
  await search.press('Enter');
  await expect(page.locator('[data-empty]')).toBeVisible();
  await expect(page.locator('[data-count]')).toHaveText('Украшений: 0');
  await page.getByRole('button', { name: 'Очистить всё', exact: true }).click();
  await expect(page.locator('[data-product-grid] article:visible')).toHaveCount(products.length);
  await expect(page.locator('[data-active]')).toBeHidden();
  expect(new URL(page.url()).search).toBe('?utm_source=test');
});

test('search closes with Escape, close button and outside click', async ({ page }) => {
  await page.goto('/');
  const trigger = page.locator('header-search summary');
  await trigger.click();
  await page.getByRole('searchbox').press('Escape');
  await expect(trigger).toBeFocused();
  await expect(page.getByRole('searchbox')).toBeHidden();
  await trigger.click();
  await page.getByRole('button', { name: 'Закрыть поиск' }).click();
  await expect(trigger).toBeFocused();
  await trigger.click();
  await page.getByRole('heading', { level: 1 }).click();
  await expect(page.getByRole('searchbox')).toBeHidden();
});

test('filters apply together, restore from URL, and reset', async ({ page }) => {
  await page.goto('/?q=кольцо');
  await page.getByRole('button', { name: 'Фильтровать' }).click();
  const dialog = page.getByRole('dialog', { name: 'Фильтры и сортировка' });
  await expect(dialog).toBeVisible();
  await expect(page.getByRole('button', { name: 'Закрыть фильтры' })).toBeFocused();
  await expectAccessible(page);
  await dialog.getByLabel('В наличии', { exact: true }).check();
  await dialog.getByLabel('От, ₽').fill('3000');
  await dialog.getByLabel('До, ₽').fill('3500');
  await dialog.getByRole('combobox').selectOption('price-desc');
  await dialog.getByRole('button', { name: 'Применить' }).click();
  await expect(dialog).toBeHidden();
  const expected = products.filter((product) => product.category === 'Кольцо' && product.price >= 300000 && product.price <= 350000 && product.variants.some((variant) => variant.available)).sort((a, b) => b.price - a.price || a.order - b.order);
  const ids = () => page.locator('[data-product-grid] article:visible').evaluateAll((cards) => cards.map((card) => card.getAttribute('data-product-id')));
  expect(await ids()).toEqual(expected.map((product) => product.id));
  await page.reload();
  expect(await ids()).toEqual(expected.map((product) => product.id));
  await page.getByRole('button', { name: 'Фильтровать' }).click();
  await expect(dialog.getByLabel('От, ₽')).toHaveValue('3000');
  await expect(dialog.getByLabel('До, ₽')).toHaveValue('3500');
  await expect(dialog.getByRole('combobox')).toHaveValue('price-desc');
  await expect(dialog.getByLabel('В наличии', { exact: true })).toBeChecked();
  await dialog.getByRole('button', { name: 'Очистить всё' }).click();
  await dialog.getByRole('button', { name: 'Применить' }).click();
  await expect(page.locator('[data-product-grid] article:visible')).toHaveCount(products.length);
  expect(new URL(page.url()).search).toBe('');
});

test('closing filters cancels edits, restores focus, and applying rejects an inverted range', async ({ page }) => {
  await page.goto('/?min=2700&max=3500');
  const trigger = page.getByRole('button', { name: 'Фильтровать' });
  await trigger.click();
  const dialog = page.getByRole('dialog', { name: 'Фильтры и сортировка' });
  await dialog.getByLabel('От, ₽').fill('9999');
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(trigger).toBeFocused();
  await expect(trigger).toHaveAttribute('aria-expanded', 'false');
  await trigger.click();
  await expect(dialog.getByLabel('От, ₽')).toHaveValue('2700');
  await dialog.getByLabel('От, ₽').fill('4000');
  await dialog.getByRole('button', { name: 'Применить' }).click();
  await expect(dialog).toBeVisible();
  expect(await dialog.getByLabel('До, ₽').evaluate((input: HTMLInputElement) => input.validity.customError)).toBe(true);
  await dialog.getByLabel('До, ₽').fill('5000');
  await dialog.getByRole('button', { name: 'Применить' }).click();
  await expect(dialog).toBeHidden();
  expect(new URL(page.url()).searchParams.get('max')).toBe('5000');
});

for (const sort of ['featured', 'price-asc', 'price-desc', 'name-asc', 'name-desc']) {
  test(`sorting ${sort} orders the visible cards`, async ({ page }) => {
    await page.goto(`/?sort=${sort}`);
    const sorted = [...ordered].sort((a, b) => {
      if (sort === 'price-asc') return a.price - b.price;
      if (sort === 'price-desc') return b.price - a.price;
      if (sort === 'name-asc') return a.name.localeCompare(b.name, 'ru');
      if (sort === 'name-desc') return b.name.localeCompare(a.name, 'ru');
      return 0;
    });
    await expect(page.locator('[data-count]')).toHaveText(`Украшений: ${products.length}`);
    expect(await page.locator('[data-product-grid] article:visible').evaluateAll((cards) => cards.map((card) => card.getAttribute('data-product-id')))).toEqual(sorted.map((product) => product.id));
  });
}

for (const query of ['min=-1&max=Infinity&sort=unknown&availability=unknown', 'min=3500&max=2700', 'min=NaN&max=9007199254740991']) {
  test(`invalid filter URL recovers: ${query}`, async ({ page }) => {
    await page.goto(`/?${query}`);
    await expect(page.locator('[data-count]')).toHaveText(`Украшений: ${products.length}`);
    await expect(page.locator('[data-product-grid] article:visible')).toHaveCount(products.length);
    expect(new URL(page.url()).search).toBe('');
  });
}

test('availability filter shows empty state for sold out items and accepts both states', async ({ page }) => {
  await page.goto('/?availability=out');
  const unavailable = products.filter((product) => product.variants.every((variant) => !variant.available));
  await expect(page.locator('[data-product-grid] article:visible')).toHaveCount(unavailable.length);
  await expect(page.locator('[data-empty]')).toBeVisible({ visible: unavailable.length === 0 });
  await page.goto('/?availability=in&availability=out');
  await expect(page.locator('[data-product-grid] article:visible')).toHaveCount(products.length);
});
