import { FAQ } from '@/lib/faq';
import { author, demo, links, site } from '@/lib/site';

/** schema.org data for <JsonLd>, so search engines and agents read the
 * product, its price, the FAQ and the docs without parsing the layout. */

/** One Organization everywhere, with an `@id` so search engines and AI answers
 * join every page's mentions into one entity, told apart from other companies
 * called dotsafe by its description, logo and profiles. */
const publisher = {
  '@type': 'Organization',
  '@id': `${site.url}/#organization`,
  name: site.name,
  url: site.url,
  description: site.description,
  logo: { '@type': 'ImageObject', url: `${site.url}/apple-icon.png`, width: 180, height: 180 },
  sameAs: site.profiles,
};

/** Who makes dotsafe and writes the blog, with an `@id` like the Organization. */
const person = {
  '@type': 'Person',
  '@id': `${author.url}/#person`,
  name: author.name,
  url: author.url,
  sameAs: author.profiles,
  worksFor: { '@id': publisher['@id'] },
};

/** The about page: dotsafe, and the person who makes it. */
export const aboutData = {
  '@context': 'https://schema.org',
  '@graph': [
    { '@type': 'AboutPage', url: `${site.url}/about`, name: `About ${site.name}`, about: publisher, mainEntity: person },
    { ...publisher, founder: { '@id': person['@id'] } },
    {
      '@type': 'BreadcrumbList',
      itemListElement: [{ '@type': 'ListItem', position: 1, name: 'About', item: `${site.url}/about` }],
    },
  ],
};

/** dotsafe as a paid developer app, for the home and pricing pages. */
const app = {
  '@type': 'SoftwareApplication',
  '@id': `${site.url}/#app`,
  name: site.name,
  description: site.description,
  url: site.url,
  applicationCategory: 'DeveloperApplication',
  applicationSubCategory: 'Secret manager',
  operatingSystem: 'macOS 13 or later, Linux (x86_64 and arm64)',
  downloadUrl: links.download,
  license: 'https://opensource.org/license/mit',
  offers: { '@type': 'Offer', price: site.price, priceCurrency: 'USD', url: `${site.url}/pricing` },
  publisher,
};

/** The pricing page: the app and its price, under the home page. */
export const pricingData = {
  '@context': 'https://schema.org',
  '@graph': [
    app,
    {
      '@type': 'BreadcrumbList',
      itemListElement: [{ '@type': 'ListItem', position: 1, name: 'Pricing', item: `${site.url}/pricing` }],
    },
  ],
};

/** The home page: the site and dotsafe as a paid macOS developer app. */
export const homeData = {
  '@context': 'https://schema.org',
  '@graph': [
    { '@type': 'WebSite', '@id': `${site.url}/#website`, name: site.name, url: site.url, description: site.description, publisher },
    app,
    {
      '@type': 'VideoObject',
      name: 'dotsafe demo',
      description:
        'A one-minute walkthrough of dotsafe: add a variable, switch environments, find any key and lock the vault.',
      thumbnailUrl: `${site.url}${demo.poster}`,
      contentUrl: `${site.url}${demo.mp4}`,
      uploadDate: demo.uploaded,
      duration: demo.duration,
      width: demo.width,
      height: demo.height,
      publisher,
    },
  ],
};

/** The FAQ shown on the home and pricing pages. */
export const faqData = {
  '@context': 'https://schema.org',
  '@type': 'FAQPage',
  mainEntity: FAQ.map(({ q, a }) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })),
};

/** A docs page, and where it sits under Docs. */
export function docsData({
  href,
  title,
  description,
  updated,
}: {
  href: string;
  title: string;
  description: string;
  /** `YYYY-MM-DD`, from lib/updated.ts. */
  updated?: string;
}) {
  const url = `${site.url}${href}`;
  const crumbs = [{ name: 'Docs', url: `${site.url}/docs` }, ...(href === '/docs' ? [] : [{ name: title, url }])];
  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'TechArticle',
        headline: title,
        description,
        url,
        ...(updated && { dateModified: updated }),
        encoding: { '@type': 'MediaObject', encodingFormat: 'text/markdown', contentUrl: `${url}.md` },
        about: { '@type': 'SoftwareApplication', name: site.name, url: site.url },
        publisher,
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: crumbs.map((c, i) => ({ '@type': 'ListItem', position: i + 1, name: c.name, item: c.url })),
      },
    ],
  };
}

/** A blog post, and where it sits under the blog. */
export function blogPostData({
  href,
  title,
  description,
  published,
  updated,
}: {
  href: string;
  title: string;
  description: string;
  /** `YYYY-MM-DD`. */
  published: string;
  updated?: string;
}) {
  const url = `${site.url}${href}`;
  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'BlogPosting',
        headline: title,
        description,
        url,
        datePublished: published,
        dateModified: updated && updated > published ? updated : published,
        image: `${site.url}/og${href}.png`,
        encoding: { '@type': 'MediaObject', encodingFormat: 'text/markdown', contentUrl: `${url}.md` },
        about: { '@type': 'SoftwareApplication', name: site.name, url: site.url },
        author: person,
        publisher,
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Blog', item: `${site.url}/blog` },
          { '@type': 'ListItem', position: 2, name: title, item: url },
        ],
      },
    ],
  };
}

/** An alternatives or use-case page, and where it sits under its hub. */
export function contentPageData({
  href,
  title,
  description,
  section,
  updated,
}: {
  href: string;
  title: string;
  description: string;
  section?: { name: string; href: string };
  /** `YYYY-MM-DD`, from lib/updated.ts. */
  updated?: string;
}) {
  const url = `${site.url}${href}`;
  const crumbs = [
    ...(section ? [{ name: section.name, url: `${site.url}${section.href}` }] : []),
    { name: title, url },
  ];
  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'WebPage',
        name: title,
        description,
        url,
        ...(updated && { dateModified: updated }),
        encoding: { '@type': 'MediaObject', encodingFormat: 'text/markdown', contentUrl: `${url}.md` },
        about: { '@type': 'SoftwareApplication', name: site.name, url: site.url },
        publisher,
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: crumbs.map((c, i) => ({ '@type': 'ListItem', position: i + 1, name: c.name, item: c.url })),
      },
    ],
  };
}
