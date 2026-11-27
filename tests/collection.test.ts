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
