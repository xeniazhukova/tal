import type { APIRoute } from 'astro';
import { getCollection } from 'astro:content';

export const GET: APIRoute = async ({ site }) => {
  const products = await getCollection('products');
  const paths = ['/', '/about/', '/contacts/', '/delivery/', '/returns/', '/care/', '/oferta/', '/privat-policy/', '/cookie-policy/', ...products.map(({ data }) => `/products/${data.slug}/`)];
  const urls = site ? paths.map((path) => `<url><loc>${new URL(path, site).href.replaceAll('&', '&amp;')}</loc></url>`).join('') : '';
  return new Response(`<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls}</urlset>`, { headers: { 'Content-Type': 'application/xml; charset=utf-8' } });
};
