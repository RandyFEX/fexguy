// Sitemap lastmod dates (Randy, December 2026, SEO migration recovery V2.1).
//
// Writes src/data/sitemap-lastmod.json: { "/path/": "<ISO date>" } for every page
// in dist/sitemap-0.xml whose last content modification can be established from
// page-level records. astro.config.mjs reads it to add <lastmod> to the sitemap.
// Vercel builds from a shallow clone without history, so the dates are generated
// here (full history: `git fetch --unshallow`) and committed. Re-run after
// content changes (commit them first):  npm run build && node scripts/sitemap-lastmod.mjs
//
// Rule, per page (its own source file, plus the page-specific component and
// data folders of the few hand-built .astro pages):
// 1. The author date of the most recent commit (on HEAD) that changed the page's
//    WORDS: visible body text, title or description. Changes to punctuation,
//    capitalization, markup, links' targets, image paths, JSON-LD or other
//    frontmatter are not counted (e.g. the Nov 2 en dash normalization). The
//    Phase 1 WordPress import itself is not a modification.
// 2. If no such commit exists after the import, the page's own published
//    modified date (JSON-LD dateModified / article:modified_time, i.e. the
//    WordPress record) when it has one.
// 3. Otherwise no lastmod. Never build or deployment times.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = new URL('..', import.meta.url).pathname;
const REF = process.env.LASTMOD_REF ?? 'HEAD'; // the branch being committed (includes main's history)
const IMPORT_COMMITS = new Set(['0e24d71f', 'e07e79b9']); // Phase 1 migration of the live WordPress pages
// Sitewide mechanical edits that changed words on many pages without changing what an
// article says (Modification Date Consistency V1.0, Randy, December 2026): they are not
// significant content modifications, so they never set a page's modified date.
//   f4da9548, 4a4151c3, c4af17e6: brand rename Final Expense Guy / FEXGuy.com -> Funeral Funds
//   51819263: Nov 2 en dash normalization ("50-85" -> "50 to 85"; squashed with #32)
//   e7c2acf0, 75f22a0c: quote-form instruction line swapped for the Get Pricing box line (26 pages)
//   9f46cab8: tables of contents changed from numbered to bulleted lists
const MECHANICAL_COMMITS = new Set(['f4da9548', '4a4151c3', 'c4af17e6', '51819263', 'e7c2acf0', '75f22a0c', '9f46cab8']);
const git = (...args) => execFileSync('git', args, { cwd: ROOT, encoding: 'utf8', maxBuffer: 1 << 28, stdio: ['ignore', 'pipe', 'ignore'] });
if (git('rev-parse', '--is-shallow-repository').trim() === 'true') throw new Error('Shallow clone: run `git fetch --unshallow` first.');

// Page-specific extra sources for the hand-built .astro pages.
const EXTRA = {
  '/': ['src/components/home'],
  '/burial-insurance/state-regulated-life-insurance/': ['src/components/investigation', 'src/components/impact'],
  '/scattering-ashes-from-a-cruise-ship/': ['src/components/cruise-ashes', 'src/data/cruise-ashes'],
  '/scattering-ashes-on-the-appalachian-trail/': ['src/components/appalachian-trail', 'src/data/appalachian-trail'],
  '/funeral-cost-map/': ['src/data/funeral-map'],
  '/reviews/': ['data/customer-reviews.json'],
};

function words(text, file) {
  if (!text) return '';
  let t = text;
  if (file.endsWith('.md')) {
    const m = t.match(/^---\n([\s\S]*?)\n---\n?/);
    const fm = m ? m[1] : '';
    const keep = fm.split('\n').filter((l) => /^(title|description):/.test(l)).join(' ');
    t = keep + ' ' + (m ? t.slice(m[0].length) : t);
  } else if (file.endsWith('.astro')) {
    t = t.replace(/^---\n[\s\S]*?\n---\n?/, '').replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ').replace(/\{[^{}]*\}/g, ' ');
  } else if (file.endsWith('.json')) {
    t = t.replace(/"(https?:)?\/\/[^"]*"/g, ' ');
  } else return ''; // .ts/.css etc.: not page content
  t = t
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/\]\([^)]*\)/g, ']') // markdown link targets
    .replace(/<[^>]+>/g, ' ') // tags and their attributes
    .replace(/https?:\/\/\S+/g, ' ')
    .replace(/&[a-z#0-9]+;/gi, ' ')
    .toLowerCase()
    .replace(/[^a-z0-9$%]+/g, ' ')
    .trim();
  return t;
}
const show = (rev, file) => { try { return git('show', `${rev}:${file}`); } catch { return ''; } };

function sourceFor(p) {
  const s = p.replace(/^\/|\/$/g, '');
  const c = p === '/' ? ['src/pages/index.astro'] : [`src/content/pages/${s}.md`, `src/content/pages/${s}/index.md`, `src/pages/${s}.astro`, `src/pages/${s}/index.astro`];
  return c.find((f) => fs.existsSync(path.join(ROOT, f)));
}

/** Most recent word-changing commit for one path (file followed through renames, or a folder). */
function lastWordChange(target) {
  const isFile = fs.statSync(path.join(ROOT, target)).isFile();
  const log = git('log', REF, '--no-merges', '--format=@@%H|%aI', '--name-status', ...(isFile ? ['--follow'] : []), '--', target);
  const commits = [];
  let cur = null;
  for (const line of log.split('\n')) {
    if (line.startsWith('@@')) { const [h, d] = line.slice(2).split('|'); cur = { h, d, files: [] }; commits.push(cur); }
    else if (line.trim() && cur) { const parts = line.split('\t'); cur.files.push({ status: parts[0], old: parts[1], file: parts[2] ?? parts[1] }); }
  }
  for (const c of commits) { // newest first
    if (IMPORT_COMMITS.has(c.h.slice(0, 8))) continue;
    const mechanical = MECHANICAL_COMMITS.has(c.h.slice(0, 8));
    for (const f of c.files) {
      if (f.status.startsWith('D')) continue;
      const before = words(show(`${c.h}^`, f.status.startsWith('R') ? f.old : f.file), f.file);
      const after = words(show(c.h, f.file), f.file);
      if (mechanical && before) continue; // a page created in such a commit still counts
      if (after && after !== before) return c.d;
    }
  }
  return null;
}

// The page's own published modified date, read from its SOURCE (the migrated
// frontmatter JSON-LD dateModified or article:modified_time), never from the built
// HTML: the site now prints this script's output there (src/lib/seo/lastmod.ts).
function publishedModified(p) {
  const src = sourceFor(p);
  if (!src || !src.endsWith('.md')) return null;
  const t = fs.readFileSync(path.join(ROOT, src), 'utf8');
  const fm = t.match(/^---\n([\s\S]*?)\n---/)?.[1] ?? '';
  return fm.match(/\\"dateModified\\":\\"([^"\\]+)\\"/)?.[1] ?? fm.match(/"article:modified_time","content":"([^"]+)"/)?.[1] ?? null;
}

const sitemap = fs.readFileSync(path.join(ROOT, 'dist/sitemap-0.xml'), 'utf8');
const pages = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => new URL(m[1]).pathname);
const out = {};
const stats = { git: 0, published: 0, omitted: [] };
for (const p of pages) {
  const src = sourceFor(p);
  const dates = [src, ...(EXTRA[p] ?? [])].filter((t) => t && fs.existsSync(path.join(ROOT, t))).map(lastWordChange).filter(Boolean);
  const fromGit = dates.sort((a, b) => Date.parse(b) - Date.parse(a))[0] ?? null;
  const pub = publishedModified(p);
  let d = fromGit;
  if (pub && (!d || Date.parse(pub) > Date.parse(d))) d = pub;
  if (!d) { stats.omitted.push(p); continue; }
  d === fromGit ? stats.git++ : stats.published++;
  out[p] = d;
}
const sorted = Object.fromEntries(Object.entries(out).sort(([a], [b]) => a.localeCompare(b)));
fs.writeFileSync(path.join(ROOT, 'src/data/sitemap-lastmod.json'), JSON.stringify(sorted, null, 2) + '\n');
console.log(`pages ${pages.length}: from git ${stats.git}, from published date ${stats.published}, omitted ${stats.omitted.length} ${stats.omitted.join(' ')}`);
