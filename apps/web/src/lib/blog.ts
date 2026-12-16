/** The blog. Each post is a Markdown file in `public/blog/<slug>.md`, starting
 * with `# Title` and `> description` like the docs, served as is at
 * `/blog/<slug>.md` and rendered into its page. Adding one is a file plus an
 * entry here; the index, sitemap, llms.txt and feed follow. */
export type Post = {
  slug: string;
  /** `YYYY-MM-DD`. The "Updated" date comes from git (lib/updated.ts). */
  published: string;
  /** A how-to or explainer, or a list comparing tools. Shown on its card. */
  kind: 'guide' | 'comparison';
};

/** The post at the top of the blog index, in its own wide card. */
export const FEATURED = 'ai-agents-and-env-files';

export const BLOG = {
  href: '/blog',
  title: 'Blog',
  description: 'How dotsafe is built, and what we learned keeping secrets away from AI agents.',
};

/** Newest first. */
export const POSTS: Post[] = [
  { slug: 'best-secret-managers-for-developers-2027', published: '2026-12-16', kind: 'comparison' },
  { slug: 'hashicorp-vault-alternatives-2027', published: '2026-12-13', kind: 'comparison' },
  { slug: 'doppler-alternatives-2027', published: '2026-12-13', kind: 'comparison' },
  { slug: 'local-first-secret-manager', published: '2026-12-13', kind: 'guide' },
  { slug: 'best-env-file-alternatives-2027', published: '2026-11-13', kind: 'comparison' },
  { slug: 'best-secret-managers-for-ai-coding-agents-2027', published: '2026-11-12', kind: 'comparison' },
  { slug: 'ai-agents-and-env-files', published: '2026-11-12', kind: 'guide' },
];

/** A post's share image, drawn from its title (src/pages/og/blog/[slug].png.ts). */
export const postImagePath = (slug: string) => `/og${BLOG.href}/${slug}.png`;

export const BLOG_PATHS = [BLOG.href, ...POSTS.map((p) => `${BLOG.href}/${p.slug}`)];
