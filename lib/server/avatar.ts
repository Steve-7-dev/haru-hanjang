/** Stable image URL. The media id in the query refreshes the browser cache after a change. */
export function avatarUrl(userId: string, mediaId: string | null | undefined): string | null {
  if (!mediaId) return null;
  return `/api/avatars/${userId}?v=${encodeURIComponent(mediaId)}&w=128`;
}
