/** Client helpers for post media kind (image vs video). */

export function isVideoContentType(contentType: string | null | undefined): boolean {
  if (!contentType) return false;
  return contentType.toLowerCase().startsWith('video/');
}

export function isVideoFile(file: File | null | undefined): boolean {
  if (!file) return false;
  return isVideoContentType(file.type);
}
