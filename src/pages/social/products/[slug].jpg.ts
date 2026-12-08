import type { APIRoute, GetStaticPaths } from 'astro';
import { getCollection } from 'astro:content';
import { resolve } from 'node:path';
import sharp from 'sharp';

export const getStaticPaths = (async () => {
  const products = await getCollection('products');
  return products.map(({ data }) => ({ params: { slug: data.slug }, props: { image: data.images[0]!.src } }));
}) satisfies GetStaticPaths;

export const GET: APIRoute = async ({ props }) => {
  const image = await sharp(resolve('src/assets/products', props.image))
    .resize(1200, 630, { fit: 'contain', background: '#fcfaf7' })
    .jpeg({ quality: 85 })
    .toBuffer();
  return new Response(new Uint8Array(image), { headers: { 'Content-Type': 'image/jpeg' } });
};
