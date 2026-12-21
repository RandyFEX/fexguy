// Semantic HTML V1.0 (Randy, December 2026): every table header cell gets a
// `scope` so assistive technology and search engines can tie data cells to
// their headers. Runs on the built HTML (astro:build:done), so migrated
// Markdown tables, component tables and generated tables are all covered
// without touching their content or appearance. A header cell that already
// has a scope is left alone.
//   - th in a row that also has td cells          -> scope="row"
//   - th spanning several columns in a header row -> scope="colgroup"
//   - any other th (header rows, thead)           -> scope="col"
import { readdirSync, readFileSync, writeFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

export function addTableScopes(html) {
  if (!html.includes('<th')) return html;
  return html.replace(/<table\b[\s\S]*?<\/table>/g, (table) =>
    table.replace(/<tr\b[\s\S]*?<\/tr>/g, (row) => {
      const hasTd = /<td\b/.test(row);
      return row.replace(/<th\b([^>]*)>/g, (tag, attrs) => {
        if (/\bscope\s*=/.test(attrs)) return tag;
        const span = Number((attrs.match(/\bcolspan\s*=\s*"?(\d+)/) || [])[1] || 1);
        const scope = hasTd ? 'row' : span > 1 ? 'colgroup' : 'col';
        return `<th${attrs} scope="${scope}">`;
      });
    }),
  );
}

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (name.endsWith('.html')) out.push(p);
  }
  return out;
}

export const tableScopeIntegration = {
  name: 'fexguy-table-scope',
  hooks: {
    'astro:build:done': ({ dir }) => {
      const root = dir instanceof URL ? dir.pathname : String(dir);
      let changed = 0;
      for (const file of walk(root)) {
        const html = readFileSync(file, 'utf8');
        const next = addTableScopes(html);
        if (next !== html) { writeFileSync(file, next); changed++; }
      }
      console.log(`[table-scope] scope added to table headers on ${changed} pages`);
    },
  },
};
