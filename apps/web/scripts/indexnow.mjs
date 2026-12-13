import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * IndexNow tells Bing (which ChatGPT search draws on), Yandex and others that
 * pages changed, so they're recrawled in hours instead of weeks. The key is
 * public by design: search engines check it against `public/<key>.txt`.
 *
 * As an Astro integration it runs after a production build on `main` in
 * Cloudflare Workers Builds (`WORKERS_CI_BRANCH`), and submits the sitemap
 * URLs whose `<lastmod>` is today, i.e. the pages this push changed. Run
 * `bun scripts/indexnow.mjs --all` after a build to submit every page once.
 * A failure only logs: it never fails the build.
 */
export const INDEXNOW_KEY = 'f5a03c9f6b01beac17a04b8032942f92';
const HOST = 'dotsafe.dev';

export function indexNow() {
  return {
    name: 'indexnow',
    hooks: {
      'astro:build:done': async ({ dir, logger }) => {
        if (process.env.WORKERS_CI_BRANCH !== 'main') return;
        const today = new Date().toISOString().slice(0, 10);
        const urls = sitemapUrls(fileURLToPath(dir)).filter((u) => u.lastmod === today).map((u) => u.loc);
        logger.info(await submit(urls));
      },
    },
  };
}

/** `<loc>` and `<lastmod>` of every URL in the built sitemap. */
function sitemapUrls(root) {
  const xml = readFileSync(join(root, 'sitemap.xml'), 'utf8');
  return [...xml.matchAll(/<url>([\s\S]*?)<\/url>/g)].map(([, entry]) => ({
    loc: entry.match(/<loc>(.*?)<\/loc>/)?.[1],
    lastmod: entry.match(/<lastmod>(.*?)<\/lastmod>/)?.[1],
  }));
}

async function submit(urls) {
  if (urls.length === 0) return 'IndexNow: no changed pages';
  try {
    const res = await fetch('https://api.indexnow.org/indexnow', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
      body: JSON.stringify({
        host: HOST,
        key: INDEXNOW_KEY,
        keyLocation: `https://${HOST}/${INDEXNOW_KEY}.txt`,
        urlList: urls,
      }),
      redirect: 'error',
      signal: AbortSignal.timeout(10_000),
    });
    return `IndexNow: ${urls.length} URLs, HTTP ${res.status}`;
  } catch (err) {
    return `IndexNow: not sent (${err instanceof Error ? err.message : err})`;
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1] && process.argv.includes('--all')) {
  const root = fileURLToPath(new URL('../dist/', import.meta.url));
  console.log(await submit(sitemapUrls(root).map((u) => u.loc)));
}
