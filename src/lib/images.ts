import type { ImageMetadata } from 'astro';

const images = import.meta.glob<{ default: ImageMetadata }>(
  '../assets/products/*.{png,jpg,jpeg,webp,avif}',
  { eager: true },
);

export function productImage(filename: string): ImageMetadata {
  const image = images[`../assets/products/${filename}`]?.default;
  if (!image) throw new Error(`Product image not found: ${filename}`);
  return image;
}
