import { defineConfig } from 'astro/config';

const site = process.env.SITE_URL?.trim() || 'https://talstudio.cc';

export default defineConfig({
  site,
  output: 'static',
  redirects: { '/privat-policy/': '/cookie-policy/' },
  image: { responsiveStyles: true },
  trailingSlash: 'always',
});
