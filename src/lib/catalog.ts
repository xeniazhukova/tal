import { z } from 'astro/zod';

const identifier = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
const text = z.string().trim().min(1);

export const productSchema = z.object({
  id: identifier,
  slug: identifier,
  name: text,
  category: text,
  color: text,
  description: text,
  materials: text,
  sizing: text.optional(),
  care: text,
  price: z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER),
  currency: z.literal('RUB'),
  order: z.number().int().nonnegative(),
  images: z.array(z.object({
    src: z.string().regex(/^[a-z0-9-]+\.(?:png|jpe?g|webp|avif)$/),
    alt: text,
  })).min(1),
  variants: z.array(z.object({
    id: identifier,
    label: text,
    available: z.boolean(),
  })).min(1),
});

export const catalogSchema = z.array(productSchema).min(1).superRefine((products, ctx) => {
  const ids = new Set<string>();
  const slugs = new Set<string>();
  const variantIds = new Set<string>();

  products.forEach((product, index) => {
    for (const [key, seen] of [['id', ids], ['slug', slugs]] as const) {
      if (seen.has(product[key])) {
        ctx.addIssue({ code: 'custom', message: `Duplicate product ${key}: ${product[key]}`, path: [index, key] });
      }
      seen.add(product[key]);
    }

    product.variants.forEach((variant, variantIndex) => {
      if (variantIds.has(variant.id)) {
        ctx.addIssue({ code: 'custom', message: `Duplicate variant ID: ${variant.id}`, path: [index, 'variants', variantIndex, 'id'] });
      }
      variantIds.add(variant.id);
    });
  });
});

export type Product = z.infer<typeof productSchema>;

export function formatPrice(price: number, currency: 'RUB') {
  return new Intl.NumberFormat('ru-RU', {
    style: 'currency', currency, minimumFractionDigits: 0, maximumFractionDigits: 2,
  }).format(price / 100);
}

export function isAvailable(product: Pick<Product, 'variants'>) {
  return product.variants.some((variant) => variant.available);
}
