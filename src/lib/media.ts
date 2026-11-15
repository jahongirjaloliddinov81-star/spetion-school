/**
 * Illustrations and sample files shipped with the website live in /public/demo
 * and are referenced in the database as "demo/<name>". They are public static
 * files (never uploads), so they need no signed link.
 */
export const STATIC_MEDIA = /^demo\/[a-z0-9-]+\.(svg|webp|png|jpg|pdf)$/;

export function isStaticMedia(path: string | null | undefined): path is string {
  return !!path && STATIC_MEDIA.test(path);
}

export function staticMediaUrl(path: string): string {
  return `/${path}`;
}
