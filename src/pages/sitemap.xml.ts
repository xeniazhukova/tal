import type { APIRoute } from 'astro';
import { getCollection } from 'astro:content';
import { categories } from '../config/categories';
import { site as brand } from '../config/site';

export const GET: APIRoute = async ({ site }) => {
  const products = await getCollection('products');
  const paths = ['/', '/about/', '/contacts/', '/delivery/', '/returns/', '/care/', '/oferta/', '/cookie-policy/', ...categories.map(({ slug }) => `/${slug}/`), ...products.map(({ data }) => `/products/${data.slug}/`)];
  const urls = site && !brand.demo ? paths.map((path) => `<url><loc>${new URL(path, site).href.replaceAll('&', '&amp;')}</loc></url>`).join('') : '';
  return new Response(`<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls}</urlset>`, { headers: { 'Content-Type': 'application/xml; charset=utf-8' } });
};
