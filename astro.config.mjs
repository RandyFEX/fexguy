import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';
import { satteri } from '@astrojs/markdown-satteri';
import { quoteFormPlugin } from './src/lib/lead/quote-form-plugin.ts';
import { unitTablePlugin } from './src/lib/coverage/unit-table.ts';
import { hubNavPlugin } from './src/lib/hub-nav.ts';
import { tableScopeIntegration } from './src/lib/build/table-scope.mjs';

// Keep in sync with `url` in src/config/site.ts.
const SITE_URL = 'https://funeralfunds.com';

// <lastmod> per page: the last content modification established from page-level
// records (scripts/sitemap-lastmod.mjs; never build or deployment time). Pages
// without a reliable date get no <lastmod>.
const LASTMOD = JSON.parse(readFileSync(new URL('./src/data/sitemap-lastmod.json', import.meta.url), 'utf8'));

// Fully static output: every page is pre-rendered HTML served from Vercel's
// CDN. No adapter: the single biggest lever for Core Web Vitals. The only
// server code is the separate Vercel Function api/health-search.js (the
// health-question search API); it does not affect any page.

// Pages marked `noindex: true`, `draft: true`, or `sitemap: false` in their
// frontmatter must not appear in the sitemap. The sitemap integration can't read content
// collections, so this scans the Markdown frontmatter directly.
function excludedContentPaths() {
  const base = new URL('./src/content/pages/', import.meta.url).pathname;
  const excluded = new Set();
  const walk = (dir) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const full = join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (/\.mdx?$/.test(entry.name) && !entry.name.startsWith('_')) {
        const frontmatter = readFileSync(full, 'utf-8').split(/^---$/m)[1] ?? '';
        if (/^\s*(noindex|draft):\s*true\b/m.test(frontmatter) || /^\s*sitemap:\s*false\b/m.test(frontmatter)) {
          const slug = full.slice(base.length).replace(/\.mdx?$/, '').replace(/(^|\/)index$/, '');
          excluded.add(`/${slug}/`.replace(/\/+/g, '/'));
        }
      }
    }
  };
  try {
    walk(base);
  } catch {
    // No content yet.
  }
  return excluded;
}

const excluded = excludedContentPaths();

export default defineConfig({
  site: SITE_URL,
  output: 'static',
  // Matches the live WordPress permalinks and vercel.json `trailingSlash: true`.
  trailingSlash: 'always',
  build: {
    format: 'directory',
    // The whole stylesheet is a few KB, so inline it on every page: no
    // render-blocking CSS request, which helps First/Largest Contentful Paint.
    inlineStylesheets: 'always',
  },
  vite: {
    // Direct preview access (src/scripts/quote-preview.ts): never in the
    // production deployment's build (Vercel sets VERCEL_ENV=production there).
    define: { __FF_PREVIEW_TOOLS__: JSON.stringify(process.env.VERCEL_ENV !== 'production') },
    build: {
      // Astro inlines a page script into the HTML when its bundle is under this
      // size (default 4 KB). The tracking + quote-form bundle is just over 4 KB,
      // so allow 8 KB: no extra request for it. (No other Vite-processed assets
      // are imported, so nothing else is affected.)
      assetsInlineLimit: 8192,
    },
  },
  markdown: {
    // <div data-quote-form></div> in page Markdown -> the quote box (lead form);
    // <div data-hub-nav="ID"></div> -> hub navigation (src/lib/hub-nav.ts);
    // <div data-unit-table="colonial-penn"></div> -> the Colonial Penn
    // coverage-per-unit tables (src/lib/coverage/unit-table.ts).
    processor: satteri({ hastPlugins: [quoteFormPlugin, hubNavPlugin, unitTablePlugin] }),
  },
  integrations: [
    tableScopeIntegration,
    sitemap({
      filter: (page) => {
        const path = new URL(page).pathname;
        // /search/ is an internal search-results page (noindex, follow).
        // /facebook/, /free-quote/, /get-rates/ and /help/ are noindex landing pages (src/pages/).
        // /health-question-search-preview/ is a non-indexed review page.
        // /trin-fbl/ is a client documents page sent by direct link (noindex, nofollow).
        return (
          !path.startsWith('/404') &&
          path !== '/search/' &&
          path !== '/facebook/' &&
          path !== '/free-quote/' &&
          path !== '/get-rates/' &&
          path !== '/test/get-rates/' &&
          // /apply/ is the 10 Easy Questions application page (noindex; Randy, November 2026).
          path !== '/apply/' &&
          path !== '/help/' &&
          // /future/ is the Future Follow-Up Request page (noindex, direct link only; Randy, December 2026).
          path !== '/future/' &&
          // /randy/ is Randy's digital business card (noindex, direct link and QR only).
          !path.startsWith('/randy/') &&
          path !== '/health-question-search-preview/' &&
          // V5.6 previews (not approved): the investigation draft and the calculator.
          path !== '/state-regulated-investigation-preview/' &&
          path !== '/impact-calculator-preview/' &&
          path !== '/trin-fbl/' &&
          !excluded.has(path)
        );
      },
      serialize: (item) => {
        const lastmod = LASTMOD[new URL(item.url).pathname];
        return lastmod ? { ...item, lastmod } : item;
      },
    }),
  ],
});
