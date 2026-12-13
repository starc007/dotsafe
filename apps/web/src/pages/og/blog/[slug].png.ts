import type { APIRoute } from 'astro';
import { BLOG, POSTS } from '@/lib/blog';
import { docsContent } from '@/lib/docs-content';
import { postShareImage } from '@/lib/share-images';

/** Each blog post's link preview, drawn once at build time from its title. */
export function getStaticPaths() {
  return POSTS.map((post) => ({ params: { slug: post.slug } }));
}

export const GET: APIRoute = ({ params }) => postShareImage(docsContent(`${BLOG.href}/${params.slug}`).title);
