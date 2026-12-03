import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { catalogSchema, isAvailable } from '../src/lib/catalog.ts';
import { filterCollection, type CollectionFilters } from '../src/lib/collection.ts';

const products = catalogSchema.parse(JSON.parse(readFileSync(new URL('../src/data/products.json', import.meta.url), 'utf8')));
const defaults: CollectionFilters = { query: '', availability: [], minPrice: null, maxPrice: null, sort: 'featured' };

test('search matches category and name regardless of case and word order', () => {
  const product = products[0]!;
  const result = filterCollection(products, { ...defaults, query: `${product.name.toUpperCase()} ${product.category.toLowerCase()}` });
  assert.ok(result.some((entry) => entry.id === product.id));
  assert.deepEqual(filterCollection(products, { ...defaults, query: 'несуществующее-украшение-123' }), []);
});

test('earring category search includes a single earring and a clip', () => {
  const mono = { ...products[0]!, id: 'mono', category: 'Моносерьга', name: 'Изогнутая моносерьга', description: 'Для левого уха.', materials: 'Серебристый цвет.' };
  const clip = { ...mono, id: 'clip', category: 'Клипса', name: 'Клипса с веточками' };
  const result = filterCollection([mono, clip], { ...defaults, query: 'Серьги' });
  assert.deepEqual(result.map((product) => product.id), ['clip', 'mono']);
});

test('search distinguishes colors of products with the same descriptive name', () => {
  const base = { ...products[0]!, category: 'Серьги', name: 'Серьги-кольца', description: 'Округлый силуэт.', materials: 'Состав уточняется.' };
  const green = { ...base, id: 'green', color: 'Зелёный' };
  const wine = { ...base, id: 'wine', color: 'Винный' };
  assert.deepEqual(filterCollection([green, wine], { ...defaults, query: 'СЕРЬГИ зеленый' }).map((product) => product.id), ['green']);
  assert.deepEqual(filterCollection([green, wine], { ...defaults, query: 'винный' }).map((product) => product.id), ['wine']);
});

test('availability and inclusive kopeck price boundaries compose with sorting', () => {
  const price = products[0]!.price;
  const result = filterCollection(products, { ...defaults, availability: ['in'], minPrice: price, maxPrice: price });
  assert.ok(result.every((product) => isAvailable(product) && product.price === price));
  assert.equal(filterCollection(products, { ...defaults, availability: ['in', 'out'] }).length, products.length);
  assert.equal(filterCollection(products, { ...defaults, minPrice: price + 1, maxPrice: price }).length, 0);
});

test('sorting does not mutate catalog and reset returns every product', () => {
  const original = products.map((product) => product.id);
  const sorted = filterCollection(products, { ...defaults, sort: 'price-desc' });
  assert.deepEqual(sorted.map((product) => product.price), products.map((product) => product.price).sort((a, b) => b - a));
  assert.deepEqual(products.map((product) => product.id), original);
  assert.equal(filterCollection(products, defaults).length, products.length);
});

test('search normalizes whitespace and ё, and matches description and materials', () => {
  const product = { ...products[0]!, name: 'Рифлёный браслет', color: 'Жёлтый', description: 'Для повседневных образов', materials: 'Латунь с покрытием' };
  for (const query of ['  ЖЕЛТЫЙ\n рифленый  ', 'повседневных латунь', '\t ']) {
    assert.deepEqual(filterCollection([product], { ...defaults, query }), [product]);
  }
  assert.deepEqual(filterCollection([product], { ...defaults, query: 'латунь отсутствует' }), []);
});

test('filter boundaries, availability, and all sort modes use deterministic examples', () => {
  const entries = [
    { ...products[0]!, id: 'b', name: 'Браслет', price: 20000, order: 2, variants: [{ id: 'b-1', label: 'Один', available: false }] },
    { ...products[0]!, id: 'c', name: 'Серьги', price: 10000, order: 1 },
    { ...products[0]!, id: 'a', name: 'Кольцо', price: 15000, order: 2 },
  ];
  const ids = (filters: Partial<CollectionFilters>) => filterCollection(entries, { ...defaults, ...filters }).map((entry) => entry.id);
  assert.deepEqual(ids({}), ['c', 'a', 'b']);
  assert.deepEqual(ids({ sort: 'unknown' }), ['c', 'a', 'b']);
  assert.deepEqual(ids({ sort: 'price-asc' }), ['c', 'a', 'b']);
  assert.deepEqual(ids({ sort: 'price-desc' }), ['b', 'a', 'c']);
  assert.deepEqual(ids({ sort: 'name-asc' }), ['b', 'a', 'c']);
  assert.deepEqual(ids({ sort: 'name-desc' }), ['c', 'a', 'b']);
  assert.deepEqual(ids({ availability: ['out'] }), ['b']);
  assert.deepEqual(ids({ availability: ['in'] }), ['c', 'a']);
  assert.deepEqual(ids({ minPrice: 15000 }), ['a', 'b']);
  assert.deepEqual(ids({ maxPrice: 15000 }), ['c', 'a']);
  assert.deepEqual(ids({ minPrice: 15000, maxPrice: 15000 }), ['a']);
  assert.deepEqual(ids({ minPrice: 20001 }), []);
  assert.deepEqual(ids({ maxPrice: 9999 }), []);
  assert.deepEqual(filterCollection([], defaults), []);
});
