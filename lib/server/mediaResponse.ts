const MEDIA_CACHE = 'private, max-age=86400, stale-while-revalidate=604800';

export function mediaEtag(id: string, byteLen: number, width: number | null): string {
  return `"${id}-${width ?? 'full'}-${byteLen}"`;
}

export function mediaCacheHeaders(etag: string, contentType?: string): HeadersInit {
  const headers: Record<string, string> = {
    'cache-control': MEDIA_CACHE,
    etag,
    vary: 'Cookie',
  };
  if (contentType) headers['content-type'] = contentType;
  return headers;
}

export function notModified(request: Request, etag: string): Response | null {
  const inm = request.headers.get('if-none-match');
  if (!inm) return null;
  const tokens = inm.split(',').map((part) => part.trim());
  if (tokens.includes(etag) || tokens.includes(`W/${etag}`) || inm === '*') {
    return new Response(null, { status: 304, headers: mediaCacheHeaders(etag) });
  }
  return null;
}

export function bytesResponse(bytes: Buffer, contentType: string, etag: string): Response {
  return new Response(new Uint8Array(bytes), {
    headers: mediaCacheHeaders(etag, contentType),
  });
}
