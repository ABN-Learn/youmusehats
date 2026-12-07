# Maintaining search discovery

After updating `data/products.json` or publishing article HTML, run:

```sh
python generate-seo-files.py
python scripts/refresh-search-metadata.py
```

Review the diff before committing. The refresh command preserves existing page
layouts, adds the first 16 published product cards to each category's HTML, checks
that published products have detail pages, aligns absolute production URLs with
Cloudflare Pages' extensionless routes, and refreshes homepage brand metadata.
Dynamic category filtering and pagination remain in `assets/js/product-catalog.js`.
If the JSON request fails, existing static cards stay available.

The sitemap generator excludes admin, preview and template directories, the
product template index, and pages marked `noindex`. Sitemap dates are retained;
the refresh command updates dates only for pages whose generated output changes.

Do not run `build-product-catalogue.py` over customized product pages without
reviewing its output: it uses a basic product template. Generate or edit detail
pages with the intended template before refreshing discovery metadata.

## Product detail SEO

After editing a product detail page, run `python scripts/optimize-product-seo.py --groups 1,2,3,4` to update its search metadata, Product/BreadcrumbList graph and buying-guide links in the existing layout. The script reads visible specification fields and writes `data/product-seo.json` for auditing. Group 1 is the 32-page Dad/Baseball pilot. It does not replace pictures, edit article HTML, change contact systems or invent offers. Confirm business specifications before changing them in the visible product page.
