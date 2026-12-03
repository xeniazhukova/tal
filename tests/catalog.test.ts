import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import test from 'node:test';
import { catalogSchema, formatPrice, isAvailable, type Product } from '../src/lib/catalog.ts';

const products = JSON.parse(readFileSync(new URL('../src/data/products.json', import.meta.url), 'utf8'));
const first = catalogSchema.parse(products)[0]!;

test('current catalog is valid and all referenced image files exist', () => {
  const catalog = catalogSchema.parse(products);
  for (const product of catalog) {
    for (const image of product.images) {
      assert.ok(existsSync(new URL(`../src/assets/products/${image.src}`, import.meta.url)), image.src);
    }
  }
});

test('catalog supports sized, one-size, and unavailable products', () => {
  const oneSize = { ...first, variants: [{ id: 'one-size', label: 'Единый размер', available: true }] };
  const sized = { ...first, variants: [{ id: 'size-16', label: '16', available: false }, { id: 'size-17', label: '17', available: true }] };
  const unavailable = { ...first, variants: first.variants.map((variant) => ({ ...variant, available: false })) };
  for (const product of [oneSize, sized, unavailable]) assert.equal(catalogSchema.safeParse([product]).success, true);
  assert.equal(isAvailable(oneSize), true);
  assert.equal(isAvailable(sized), true);
  assert.equal(isAvailable(unavailable), false);
  assert.equal(isAvailable({ variants: [] }), false);
});

test('catalog allows omitted measurements but rejects empty provided details', () => {
  const withoutMeasurements = { ...first };
  delete withoutMeasurements.sizing;
  assert.equal(catalogSchema.safeParse([withoutMeasurements]).success, true);
  for (const change of [{ sizing: '' }, { materials: '' }, { description: '' }, { care: '' }]) {
    assert.equal(catalogSchema.safeParse([{ ...withoutMeasurements, ...change }]).success, false);
  }
});

test('catalog rejects duplicate identities, URLs, and variant IDs', () => {
  const second: Product = { ...first, id: `${first.id}-copy`, slug: `${first.slug}-copy`, variants: first.variants.map((variant) => ({ ...variant, id: `${variant.id}-copy` })) };
  for (const invalid of [
    [first, { ...second, id: first.id }],
    [first, { ...second, slug: first.slug }],
    [first, { ...second, variants: first.variants }],
  ]) assert.equal(catalogSchema.safeParse(invalid).success, false);
});

test('catalog rejects invalid money, empty galleries, and missing variants', () => {
  for (const change of [
    { price: -1 }, { price: 100.5 }, { price: Number.MAX_SAFE_INTEGER + 1 },
    { images: [] }, { variants: [] }, { slug: '../invalid' },
  ]) assert.equal(catalogSchema.safeParse([{ ...first, ...change }]).success, false);
});

test('prices are formatted from kopecks without losing fractional amounts', () => {
  assert.match(formatPrice(890000, 'RUB'), /^8\s900\s₽$/);
  assert.match(formatPrice(890050, 'RUB'), /^8\s900,5\s₽$/);
  assert.match(formatPrice(0, 'RUB'), /^0\s₽$/);
  assert.match(formatPrice(1, 'RUB'), /^0,01\s₽$/);
});

test('catalog rejects empty catalogs, malformed identities and unsafe image paths', () => {
  assert.equal(catalogSchema.safeParse([]).success, false);
  for (const change of [
    { id: '' }, { id: 'Tal-1' }, { slug: 'two--hyphens' },
    { order: -1 }, { order: 0.5 }, { currency: 'USD' },
    { price: NaN }, { price: Infinity }, { price: '340000' },
    { images: [{ src: '../ring.png', alt: 'Кольцо' }] },
    { images: [{ src: 'ring.svg', alt: 'Кольцо' }] },
    { images: [{ src: 'ring.png', alt: '  ' }] },
    { variants: [{ id: 'bad/id', label: '17', available: true }] },
    { variants: [{ id: 'valid', label: ' ', available: true }] },
    { variants: [{ id: 'valid', label: '17', available: 'true' }] },
  ]) assert.equal(catalogSchema.safeParse([{ ...first, ...change }]).success, false, JSON.stringify(change));
  for (const field of ['name', 'category', 'color', 'description', 'materials', 'care', 'sizing']) {
    assert.equal(catalogSchema.safeParse([{ ...first, [field]: ' \n ' }]).success, false, field);
  }
});

test('catalog rejects repeated variant IDs within a product with a useful error path', () => {
  const parsed = catalogSchema.safeParse([{ ...first, variants: [first.variants[0], first.variants[0]] }]);
  assert.equal(parsed.success, false);
  if (!parsed.success) assert.deepEqual(parsed.error.issues[0]?.path, [0, 'variants', 1, 'id']);
});

test('catalog trims copy and supports each allowed raster format', () => {
  for (const extension of ['png', 'jpg', 'jpeg', 'webp', 'avif']) {
    const [product] = catalogSchema.parse([{ ...first, name: ' Кольцо ', images: [{ src: `ring-1.${extension}`, alt: ' Кольцо на руке ' }] }]);
    assert.equal(product!.name, 'Кольцо');
    assert.equal(product!.images[0]!.alt, 'Кольцо на руке');
  }
});
