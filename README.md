# Tal (Таль)

A jewelry brand storefront built with **Astro, TypeScript, and plain CSS**. Includes a homepage, product pages, an About page, contact information, delivery, returns, care guides, privacy pages, and a 404 page. The site is statically generated, with no React, Tailwind, or server database.

## Getting started

Requires Node.js >= 22.23.4 and pnpm 12.23.0, pinned in `package.json`.

```sh
pnpm install
pnpm dev
```

Checks and production build:

```sh
pnpm test
pnpm check
pnpm build
pnpm preview
```

## Automated tests

Install the Playwright browsers once:

```sh
pnpm exec playwright install chromium firefox webkit
```

```sh
pnpm test:coverage # Unit tests and coverage for catalog and filtering logic
pnpm test:e2e      # Production build and browser tests
pnpm test:all      # Unit tests, Astro/TypeScript checks, and browser tests
```

Playwright builds the site and starts a dedicated server at `127.0.0.1:4329`. It tests Chromium, Firefox, WebKit, mobile Chrome, and mobile Safari; the mobile projects emulate devices. Tests read the current catalog, open every product page, and check images, product data, sizes, care instructions, ordering state, related products, and accessibility with axe. Additional checks cover search, every sort mode, filters and their URLs, resetting and canceling, invalid prices, keyboard navigation, menus, 404 responses, metadata, robots/sitemap, overflow at different viewport widths, and operation without JavaScript. JavaScript errors and failed asset requests fail the tests.

Playwright is pinned to 1.64.1 because its bundled Firefox crashes in 1.65.x when ARIA locators are used with axe ([upstream issue](https://github.com/microsoft/playwright/issues/44135)). Once a stable fix is available, update the package and rerun the full suite.

Run one browser and view the report:

```sh
pnpm test:e2e --project=chromium
pnpm exec playwright show-report
```

Canonical URLs, Open Graph metadata, and the sitemap are checked with a separate build using a configured domain. The test domain is not saved in the site's configuration:

```sh
TEST_SITE_URL=https://tal.example pnpm test:e2e --project=chromium --grep 'metadata|robots|unknown routes'
```

GitHub Actions runs checks on pushes and pull requests and saves HTML reports and failure traces. The unit report's 100% coverage applies only to `src/lib/catalog.ts` and `src/lib/collection.ts`, not the whole site. Automated checks do not assess photo accuracy, composition, screen-reader use on real devices, or Railway/nginx. Ordering and indexing are tested with the current `site` configuration; enabling either requires a separate check before publication. See the [Playwright accessibility testing documentation](https://playwright.dev/docs/accessibility-testing) for details about the automated accessibility checks.

## Editing content

| Content | Location |
| --- | --- |
| Products | `src/data/products.json` |
| Data structure and uniqueness validation | `src/lib/catalog.ts`, `src/content.config.ts` |
| Product images | `src/assets/products/` |
| Brand name, description, contact details, and preview mode | `src/config/site.ts` |
| Shared fonts, colors, dimensions, and spacing | `src/styles/global.css` |
| Component styles | The `<style>` block in each `.astro` file |
| Homepage and About page copy | `src/pages/index.astro`, `src/pages/about.astro` |
| Contact, delivery, returns, care, and legal pages | `src/pages/contacts.astro`, `delivery.astro`, `returns.astro`, `care.astro`, `oferta.astro`, `cookie-policy.astro` |
| Information page layout | `src/layouts/InformationLayout.astro` |

The About page is a personal letter from Xenia, signed “Founder of Tal,” with a geometric portrait. A “View jewelry” link closes the letter beside the signature. On desktop, the text size responds to both viewport width and height. The `output/` directory holds temporary variations and is excluded from Git and the Docker build context.

Catalog data reference: [Catalog inventory](docs/catalog-source.md).

### Adding a product

Add an object to `src/data/products.json` and its images to `src/assets/products/`. The product appears on the homepage automatically, and its page is generated during the build. The storefront's product copy is in Russian, as in this example:

```json
{
  "id": "tal-005",
  "slug": "ring-example",
  "name": "Кольцо с овальной вставкой",
  "category": "Кольцо",
  "color": "Серебристый",
  "description": "Описание украшения.",
  "materials": "Материал и характеристики.",
  "sizing": "Размер US 7. Внутренний диаметр — около 17,3 мм.",
  "care": "Рекомендации по уходу.",
  "price": 850000,
  "currency": "RUB",
  "order": 5,
  "images": [
    { "src": "example.png", "alt": "Описание фотографии украшения" }
  ],
  "variants": [
    { "id": "tal-005-17", "label": "17", "available": true },
    { "id": "tal-005-18", "label": "18", "available": false }
  ]
}
```

`price` is stored in **kopecks**: `850000` = ₽8,500. Product and variant IDs are permanent; `slug` determines the URL, such as `/products/ring-example/`. Product IDs, URLs, and variant IDs must be unique. Images can be PNG, JPG, JPEG, WebP, or AVIF; filenames use lowercase Latin letters, digits, and hyphens. Image order determines the product gallery and card carousel, with the first image used as the cover. The `order` field controls product order. For jewelry without size options, keep a single variant labeled `Единый размер` (“One size”).

`name` is the full descriptive name, including the type of jewelry, such as “Triple ring” or “Hoop earrings.” `category` supports search and grouping and is not added to the name again. `color` is required for search, image captions, and the page title; the storefront does not display a separate color row. Color describes appearance; composition and plating belong in `materials`.

`sizing` contains optional measurements shown in the size tab. Omit the field when measurements are unavailable so the empty tab stays hidden. A size selector appears only when there are multiple variants. Line breaks (`\n`) are preserved. Use measurements for the specific product rather than a generic US size chart. Unknown specifications remain in working notes; internal caveats and repetitive package-content labels are not displayed in the storefront. Care instructions are tailored to plated metal, enamel, stones, and delicate structures.

Do not change a published `slug` without redirecting its old URL. Availability changes require a new build; this is not an inventory management system.

## Railway

The Dockerfile builds Astro with Node.js and serves the generated files through nginx. `astro preview` is only used locally. The container listens on Railway's `PORT`, and unknown URLs return a real HTTP 404 with the custom error page.

1. Connect the GitHub repository to Railway. The Dockerfile is detected automatically.
2. Add `SITE_URL` with your own domain. The Dockerfile declares it as a build argument.
3. Deploy, connect your domain, and configure DNS using the values provided by Railway.
4. Redeploy after changing products, contact details, demo mode, or the domain.

Railway and the domain have not been connected as part of this implementation. Validate the Docker image in an environment with Docker or during the first Railway build.
