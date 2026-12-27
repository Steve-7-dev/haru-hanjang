export type MediaWidth = 128 | 256 | 640;

/** Append a thumbnail width to same-origin media/avatar URLs. Leaves blob/data URLs unchanged. */
export function withMediaWidth(uri: string | null | undefined, width: MediaWidth): string {
  if (!uri) return '';
  if (uri.startsWith('blob:') || uri.startsWith('data:')) return uri;
  try {
    const url = new URL(uri, 'http://local.invalid');
    url.searchParams.set('w', String(width));
    return `${url.pathname}${url.search}`;
  } catch {
    const join = uri.includes('?') ? '&' : '?';
    return `${uri}${join}w=${width}`;
  }
}
