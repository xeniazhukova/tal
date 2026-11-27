import type { APIRoute } from 'astro';
import { site as brand } from '../config/site';

export const GET: APIRoute = ({ site }) => new Response(
  `User-agent: *\n${brand.demo ? 'Disallow: /' : 'Allow: /'}\n${site && !brand.demo ? `Sitemap: ${new URL('/sitemap.xml', site)}\n` : ''}`,
  { headers: { 'Content-Type': 'text/plain; charset=utf-8' } },
);
