import { defineCollection } from 'astro:content';
import { file } from 'astro/loaders';
import products from './data/products.json';
import { catalogSchema, productSchema } from './lib/catalog';

// Validate the whole catalog before the loader can overwrite duplicate identifiers.
catalogSchema.parse(products);

export const collections = {
  products: defineCollection({
    loader: file('src/data/products.json'),
    schema: productSchema,
  }),
};
