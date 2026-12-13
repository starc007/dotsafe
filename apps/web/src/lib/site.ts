/** Links used across the landing page. */
export const links = {
  // The .dmg itself, so the button downloads instead of opening GitHub. Every
  // release uploads an unversioned copy (scripts/release.sh), so this never changes.
  download: 'https://github.com/starc007/dotsafe/releases/latest/download/dotsafe.dmg',
  // Every platform's installers, on one page (lib/downloads.ts).
  downloads: '/download',
  linux: '/download#linux',
  github: 'https://github.com/starc007/dotsafe',
  releases: 'https://github.com/starc007/dotsafe/releases',
  issues: 'https://github.com/starc007/dotsafe/issues',
  docs: '/docs',
};

/** The walkthrough on the home page (src/components/landing/DemoPlayer.tsx), served
 * from public/demo. The only sound is background music (see its README), so
 * there are no captions. */
export const demo = {
  mp4: '/demo/dotsafe-demo.mp4',
  webm: '/demo/dotsafe-demo.webm',
  poster: '/demo/dotsafe-demo-poster.jpg',
  width: 1856,
  height: 1080,
  length: '1:08',
  duration: 'PT1M8S',
  uploaded: '2026-11-05',
};

/** The licensing API (apps/api). Set PUBLIC_API_URL to try checkout against
 * a local `wrangler dev` (http://localhost:8787). */
export const apiUrl = import.meta.env.PUBLIC_API_URL ?? 'https://api.dotsafe.dev';

/** Tracwell analytics for the site (src/scripts/analytics.ts). The
 * project key is public. It only runs in production builds. */
export const tracwell = {
  projectKey: 'tw_live_2d31439b54f94658b0b1823716b97c65',
};

/** The site itself, for metadata, the sitemap and structured data. */
export const site = {
  url: 'https://dotsafe.dev',
  name: 'dotsafe',
  title: 'dotsafe: the open source secret manager for developers and AI agents',
  description:
    'A local-first, open source secret manager for developers and AI agents. Keep .env secrets encrypted on your Mac and synced through iCloud, Dropbox, S3 or storage you own.',
  price: '49',
  /** dotsafe's own profiles elsewhere, for `sameAs` in structured data. Add
   * each new one (X, Product Hunt, AlternativeTo…) here. */
  profiles: [links.github],
};

/** Who writes the blog, for each post's byline and its `author`. */
export const author = {
  name: 'Saurabh Chauhan',
  url: 'https://saura3h.xyz',
  x: '@saurra3h',
  profiles: ['https://github.com/starc007', 'https://x.com/saurra3h', 'https://www.linkedin.com/in/starc007'],
};
