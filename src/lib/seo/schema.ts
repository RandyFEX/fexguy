// Shared structured data (JSON-LD). Every page's graph points at the same
// canonical entities, defined once here (Structured Data V1.0, Randy,
// December 2026):
// - Funeral Funds as an InsuranceAgency (a Schema.org Organization subtype;
//   one business entity, @id /#organization),
// - FuneralFunds.com as the WebSite (@id /#website),
// - Randy VanderVaate as the Person and author (@id /randy-vandervaate/#person).
// The article template (ArticleLayout) and the hand-built pages emit
// articleGraph() / pageGraph(); pages that still carry migrated WordPress
// JSON-LD print it through normalizeMigratedJsonLd(), which swaps in these
// entities. Only facts already published on the site are used; no ratings,
// reviews, offers, prices or FAQ markup is generated.

import { site } from '@/config/site';
import { lastModified } from './lastmod';

export type JsonLd = Record<string, unknown>;

const BASE = site.url.replace(/\/$/, '');

export const IDS = {
  organization: `${BASE}/#organization`,
  website: `${BASE}/#website`,
  logo: `${BASE}/#logo`,
  randy: `${BASE}/randy-vandervaate/#person`,
} as const;

export const absoluteUrl = (path: string): string => new URL(path, `${BASE}/`).toString();

/** Funeral Funds, the public brand, publisher and insurance agency. Facts as
 * published on /contact/, /about/, /licenses/ and the footer. */
export function organizationEntity(): JsonLd {
  const logo = absoluteUrl(site.logo.src);
  return {
    '@type': 'InsuranceAgency',
    '@id': IDS.organization,
    name: 'Funeral Funds',
    legalName: 'Saturn Street, LLC',
    alternateName: 'Final Expense Guy', // former name (2025-2026); the business began as Funeral Funds of America
    url: `${BASE}/`,
    description: 'Independent life insurance agency, licensed in most States, offering burial, cremation and final expense life insurance.',
    foundingDate: '2015', // the insurance business (Randy, December 2026); not the 2008 domain registration or the LLC
    telephone: '+1-888-862-9456',
    // The published mailing address (a mailbox, not an office open to
    // customers): marked as a mailing address, with no geo or opening hours.
    address: {
      '@type': 'PostalAddress',
      contactType: 'Mailing address',
      name: 'Funeral Funds mailing address',
      streetAddress: '2300 Olympia Drive #270179',
      addressLocality: 'Flower Mound',
      addressRegion: 'TX',
      postalCode: '75027',
      addressCountry: 'US',
    },
    contactPoint: {
      '@type': 'ContactPoint',
      telephone: '+1-888-862-9456',
      contactType: 'sales',
      availableLanguage: 'English',
    },
    logo: { '@type': 'ImageObject', '@id': IDS.logo, url: logo, contentUrl: logo, width: site.logo.width, height: site.logo.height, caption: 'Funeral Funds' },
    image: { '@id': IDS.logo },
    founder: { '@id': IDS.randy },
    sameAs: ORGANIZATION_SAME_AS,
  };
}

/** FuneralFunds.com. */
export function websiteEntity(): JsonLd {
  return {
    '@type': 'WebSite',
    '@id': IDS.website,
    name: 'Funeral Funds',
    url: `${BASE}/`,
    inLanguage: 'en-US',
    publisher: { '@id': IDS.organization },
  };
}

// Randy's confirmed profile URLs (Structured Data V1.3, Randy, December 2026).
// Never press articles; never the retired Medium/Flipboard profiles.
const RANDY_SAME_AS = [
  'https://www.linkedin.com/in/randyvandervaate/',
  'https://x.com/rvandervaate',
  'https://www.facebook.com/randyvandervaate.lifeinsurance/',
  'https://www.instagram.com/randyvandervaate',
];

/** The Funeral Funds YouTube channel (Randy, V1.3). */
const ORGANIZATION_SAME_AS = ['https://www.youtube.com/@FuneralFunds'];


/** Randy VanderVaate, the author. Image: the headshot the article byline uses
 * (scripts/optimize-randy-headshot.mjs). Job title and affiliation as the byline
 * shows them; license numbers as /licenses/ shows them. */
export function randyEntity(): JsonLd {
  return {
    '@type': 'Person',
    '@id': IDS.randy,
    name: 'Randy VanderVaate',
    url: absoluteUrl('/randy-vandervaate/'),
    jobTitle: 'Licensed Life Insurance Agent',
    description: 'Founder and President of Funeral Funds, a licensed life insurance agent since 2015 specializing in final expense life insurance.',
    image: { '@type': 'ImageObject', url: absoluteUrl('/images/randy/randy-vandervaate-240.jpg'), width: 240, height: 240 },
    worksFor: { '@id': IDS.organization },
    // The migrated knowsAbout list ("Serior" typo corrected).
    knowsAbout: ['Burial and Cremation Insurance', 'Burial Insurance', 'Cremation Insurance', 'Funeral Insurance', 'Term Life Insurance', 'Whole Life Insurance', 'Index Universal Life Insurance IUL', 'Senior Life Insurance'],
    hasCredential: [
      {
        '@type': 'EducationalOccupationalCredential',
        name: 'Texas Resident Life & Health Insurance License',
        credentialCategory: 'license',
        identifier: '2050599',
        recognizedBy: { '@type': 'GovernmentOrganization', name: 'Texas Department of Insurance' },
        url: absoluteUrl('/licenses/'),
      },
    ],
    identifier: { '@type': 'PropertyValue', propertyID: 'NAIC National Producer Number (NPN)', value: '17792459' },
    sameAs: RANDY_SAME_AS,
  };
}

// --- Migrated (WordPress/Rank Math) JSON-LD ---------------------------------
// Pages outside the article template print their migrated JSON-LD. These
// technical corrections (Randy, October 2026) point it at the canonical
// entities above and leave every other value as migrated:
// - the WordPress author "Final Expense Guy" (/author/rvanderv8/, a 404) is
//   dropped and every reference to it points to Randy's canonical Person,
//   which is added to the graph when it isn't already there;
// - an Organization named "FEX Guy" ("Funeral Funds" since the domain
//   migration) without an @id becomes a reference to
//   the canonical Organization;
// - a stray quote at the end of an image URL is removed;
// - a `knowsAbout` written as a numbered object becomes the plain list of
//   its values (same values, same order);
// - the homepage SearchAction targets the site search (/search/?q=), not
//   WordPress's /?s=.

const LEGACY_AUTHOR = `${BASE}/author/rvanderv8/`;

export function normalizeMigratedJsonLd(block: string): string {
  let data: unknown;
  try {
    data = JSON.parse(block);
  } catch {
    return block;
  }
  let changed = false;
  let needsRandy = false;
  const fix = (o: unknown): unknown => {
    if (Array.isArray(o)) {
      const out = o.filter((v) => !(isNode(v) && v['@type'] === 'Person' && v['@id'] === LEGACY_AUTHOR)).map(fix);
      if (out.length !== o.length) {
        changed = true;
        needsRandy = true;
      }
      return out;
    }
    if (!isNode(o)) return o;
    if (o['@id'] === LEGACY_AUTHOR) {
      changed = true;
      needsRandy = true;
      return { '@id': IDS.randy };
    }
    if (o['@type'] === 'Organization' && !o['@id'] && (o.name === 'FEX Guy' || o.name === 'Funeral Funds')) {
      changed = true;
      return { '@id': IDS.organization };
    }
    const n: JsonLd = {};
    for (const [k, v] of Object.entries(o)) n[k] = fix(v);
    if (typeof n.image === 'string' && n.image.endsWith('"')) {
      n.image = n.image.replace(/"+$/, '');
      changed = true;
    }
    if (isNode(n.knowsAbout) && n.knowsAbout['@type'] === 'knowsAbout') {
      n.knowsAbout = Object.entries(n.knowsAbout)
        .filter(([k]) => /^\d+$/.test(k))
        .sort(([a], [b]) => Number(a) - Number(b))
        .map(([, v]) => v);
      changed = true;
    }
    // Structured Data V1.0: migrated FAQPage markup is dropped. The one page
    // that carried it (/colonial-penn-burial-insurance-review/) marked up
    // questions and answers that differ from its visible FAQ, which Google's
    // structured data policies don't allow.
    const isFaq = (v: unknown) => isNode(v) && v['@type'] === 'FAQPage';
    if (isFaq(n.subjectOf) || (Array.isArray(n.subjectOf) && n.subjectOf.some(isFaq))) {
      const rest = Array.isArray(n.subjectOf) ? n.subjectOf.filter((v) => !isFaq(v)) : [];
      if (rest.length) n.subjectOf = rest;
      else delete n.subjectOf;
      changed = true;
    }
    if (n['@type'] === 'SearchAction' && n.target === `${BASE}/?s={search_term_string}`) {
      n.target = `${BASE}/search/?q={search_term_string}`;
      changed = true;
    }
    return n;
  };
  const fixed = fix(data);
  void changed;
  void needsRandy;
  if (isNode(fixed) && fixed['@type'] === 'FAQPage') return '';
  if (isNode(fixed) && Array.isArray(fixed['@graph'])) fixed['@graph'] = canonicalGraph(fixed['@graph'] as unknown[]);
  return JSON.stringify(fixed).replace(/</g, '\\u003c');
}

// Structured Data V1.0: the migrated graph's own copies of the business, the
// website and Randy are replaced by the canonical entities (so every page
// describes them identically), and Rank Math's "Article" on the homepage,
// /about/ and /contact/ (not articles) is dropped, their WebPage becoming
// AboutPage / ContactPage. Every referenced canonical entity is present.
const NOT_ARTICLES: Record<string, string | undefined> = {
  [`${BASE}/#webpage`]: undefined,
  [`${BASE}/about/#webpage`]: 'AboutPage',
  [`${BASE}/contact/#webpage`]: 'ContactPage',
};

function canonicalGraph(graph: unknown[]): unknown[] {
  const out: unknown[] = [];
  for (const n of graph) {
    if (!isNode(n)) {
      out.push(n);
      continue;
    }
    if (n['@type'] === 'Article' && isNode(n.mainEntityOfPage) && (n.mainEntityOfPage['@id'] as string) in NOT_ARTICLES) continue;
    if (n['@type'] === 'Person' && (n['@id'] === IDS.randy || (!n['@id'] && n.name === 'Randy VanderVaate'))) continue;
    if (n['@id'] === IDS.organization) continue;
    if (n['@id'] === IDS.website) {
      out.push({ ...websiteEntity(), ...(n.potentialAction ? { potentialAction: n.potentialAction } : {}) });
      continue;
    }
    const type = NOT_ARTICLES[n['@id'] as string];
    if (type && n['@type'] === 'WebPage') {
      out.push({ ...n, '@type': type, about: { '@id': IDS.organization } });
      continue;
    }
    if ((n['@type'] === 'Article' || n['@type'] === 'BlogPosting') && !n.author) {
      out.push({ ...n, author: { '@id': IDS.randy } });
      continue;
    }
    out.push(n);
  }
  out.unshift(organizationEntity());
  const text = JSON.stringify(out);
  if (text.includes(`"${IDS.randy}"`)) out.push(randyEntity());
  if (!out.some((v) => isNode(v) && v['@id'] === IDS.website) && text.includes(`"${IDS.website}"`)) out.splice(1, 0, websiteEntity());
  return out;
}

const isNode = (v: unknown): v is JsonLd => !!v && typeof v === 'object' && !Array.isArray(v);

// --- Dates ------------------------------------------------------------------
// A page's dates come only from its migrated values: the WordPress JSON-LD
// (Article, else WebPage), else its article:/og: meta tags. Never the build,
// the current time, file times or git: a template change must not make a
// page look modified. A missing or invalid date is left out.

const ISO_DATE = /^\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:\d{2})?)?$/;

export interface PageDates {
  published?: string;
  modified?: string;
}

export function migratedDates(jsonLd: string[] = [], headMeta: { property?: string; name?: string; content: string }[] = []): PageDates {
  const nodes: Record<string, unknown>[] = [];
  const walk = (o: unknown): void => {
    if (Array.isArray(o)) o.forEach(walk);
    else if (o && typeof o === 'object') {
      nodes.push(o as Record<string, unknown>);
      Object.values(o).forEach(walk);
    }
  };
  for (const block of jsonLd) {
    try {
      walk(JSON.parse(block));
    } catch {
      // Unparseable legacy block: no dates from it.
    }
  }
  const pick = (key: 'datePublished' | 'dateModified'): string | undefined => {
    for (const types of [['Article', 'BlogPosting'], ['WebPage']]) {
      const v = nodes.find((n) => types.includes(n['@type'] as string) && typeof n[key] === 'string')?.[key] as string | undefined;
      if (v && ISO_DATE.test(v)) return v;
    }
    return undefined;
  };
  const meta = (...names: string[]) => {
    const v = headMeta.find((m) => names.includes(m.property ?? m.name ?? ''))?.content;
    return v && ISO_DATE.test(v) ? v : undefined;
  };
  return {
    published: pick('datePublished') ?? meta('article:published_time'),
    modified: pick('dateModified') ?? meta('article:modified_time', 'og:updated_time'),
  };
}

// --- Article pages ------------------------------------------------------------

export interface GraphImage {
  url: string;
  width?: number;
  height?: number;
}

export interface ArticleGraphInput {
  /** Absolute canonical URL of the page. */
  url: string;
  /** Visible H1, plain text. */
  headline: string;
  /** The page's meta description. */
  description?: string;
  /** The page's visible breadcrumb trail (same data as the Breadcrumbs component);
   * the last crumb is the page itself. */
  crumbs?: { label: string; href?: string }[];
  dates: PageDates;
  /** The page's existing representative image (its og:image, else its visible
   * header illustration), if any. */
  image?: GraphImage;
}

const imageObject = (image: GraphImage, id: string): JsonLd => ({
  '@type': 'ImageObject',
  '@id': id,
  url: image.url,
  contentUrl: image.url,
  ...(image.width ? { width: image.width } : {}),
  ...(image.height ? { height: image.height } : {}),
});

const serialize = (graph: JsonLd[]) =>
  // `<` escaped so no value can end the inline <script> early.
  JSON.stringify({ '@context': 'https://schema.org', '@graph': graph }).replace(/</g, '\\u003c');

/** The complete JSON-LD graph of an article page (one block). */
export function articleGraph({ url, headline, description, crumbs, dates, image }: ArticleGraphInput): string {
  return pageGraph({ url, name: headline, description, crumbs, image, article: { headline, dates } });
}

export interface PageGraphInput {
  url: string;
  name: string;
  description?: string;
  /** WebPage subtype, e.g. CollectionPage. */
  type?: string;
  crumbs?: { label: string; href?: string }[];
  image?: GraphImage;
  /** Present when the page is an article written by Randy (visible byline). */
  article?: { headline: string; dates: PageDates };
}

/** The JSON-LD graph of a page: the canonical entities, its WebPage and, when
 * given, its Article and BreadcrumbList. */
export function pageGraph({ url, name, description, type = 'WebPage', crumbs, image, article }: PageGraphInput): string {
  const webpageId = `${url}#webpage`;
  const breadcrumbId = `${url}#breadcrumb`;
  const imageId = `${url}#primaryimage`;
  const own = article?.dates ?? {};
  const dates = { ...own, modified: lastModified(new URL(url).pathname) ?? own.modified };
  const graph: JsonLd[] = [
    organizationEntity(),
    websiteEntity(),
    randyEntity(),
    {
      '@type': type,
      '@id': webpageId,
      url,
      name,
      ...(description ? { description } : {}),
      inLanguage: 'en-US',
      isPartOf: { '@id': IDS.website },
      ...(image ? { primaryImageOfPage: { '@id': imageId } } : {}),
      ...(dates.published ? { datePublished: dates.published } : {}),
      ...(dates.modified ? { dateModified: dates.modified } : {}),
      ...(crumbs ? { breadcrumb: { '@id': breadcrumbId } } : {}),
      ...(article ? {} : { publisher: { '@id': IDS.organization } }),
    },
  ];
  if (image) graph.push(imageObject(image, imageId));
  if (article) {
    graph.push({
      '@type': 'Article',
      '@id': `${url}#article`,
      headline: article.headline,
      ...(description ? { description } : {}),
      author: { '@id': IDS.randy },
      publisher: { '@id': IDS.organization },
      ...(dates.published ? { datePublished: dates.published } : {}),
      ...(dates.modified ? { dateModified: dates.modified } : {}),
      ...(image ? { image: { '@id': imageId } } : {}),
      inLanguage: 'en-US',
      isPartOf: { '@id': webpageId },
      mainEntityOfPage: { '@id': webpageId },
    });
  }
  if (crumbs) {
    graph.push({
      '@type': 'BreadcrumbList',
      '@id': breadcrumbId,
      itemListElement: crumbs.map((c, i) => ({
        '@type': 'ListItem',
        position: i + 1,
        name: c.label,
        item: i === crumbs.length - 1 ? url : absoluteUrl(c.href ?? '/'),
      })),
    });
  }
  return serialize(graph);
}
