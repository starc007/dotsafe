import { site } from '@/lib/site';
import { BLOG, BLOG_PATHS, POSTS } from '@/lib/blog';
import { CONTENT_PATHS } from '@/lib/content-pages';
import { DOCS_PATHS } from '@/lib/docs';
import { RELEASES } from '@/lib/changelog';
import { filesUpdated, newest, pageUpdated } from '@/lib/updated';

/** Every page on the site. Add new routes here; docs pages come from lib/docs.ts. */
const PAGES = ['', '/pricing', '/download', '/changelog', '/about', '/privacy', '/terms', ...DOCS_PATHS, ...CONTENT_PATHS, ...BLOG_PATHS];

/** Pages built from code and data rather than a Markdown file: what they're made of. */
const SOURCES: Record<string, string[]> = {
  '': ['src/pages/index.astro', 'src/components/landing', 'src/lib/faq.ts'],
  '/pricing': ['src/pages/pricing.astro', 'src/lib/pricing.ts', 'src/lib/faq.ts'],
  '/download': ['src/pages/download.astro', 'src/lib/downloads.ts'],
  '/changelog': ['src/pages/changelog.astro', 'src/lib/changelog.ts'],
};

const lastRelease = RELEASES.find((r) => r.date)?.date;
const published = new Map(POSTS.map((p) => [`${BLOG.href}/${p.slug}`, p.published]));

function updated(path: string): string | undefined {
  if (path in SOURCES) return newest([filesUpdated(SOURCES[path]), path === '/changelog' ? lastRelease : undefined]);
  // A hub (alternatives, use cases, rotation, the blog) changes when its pages do.
  const children = PAGES.filter((p) => p.startsWith(`${path}/`));
  const own = children.length && path !== '/docs' ? undefined : pageUpdated(path);
  return newest([own, published.get(path), ...children.map((p) => updated(p))]);
}

export function GET() {
  const urls = PAGES.map((path) => {
    const date = updated(path);
    const lastmod = date ? `\n<lastmod>${date}</lastmod>` : '';
    return `<url>\n<loc>${site.url}${path}</loc>${lastmod}\n<priority>${path === '' ? 1 : 0.7}</priority>\n</url>`;
  });
  return new Response(
    `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join('\n')}\n</urlset>\n`,
    { headers: { 'Content-Type': 'application/xml' } },
  );
}
