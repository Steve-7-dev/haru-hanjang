export class RequestBodyTooLargeError extends Error {
  constructor() {
    super('request body too large');
    this.name = 'RequestBodyTooLargeError';
  }
}

/**
 * Read a request body while enforcing a hard byte cap.
 * Content-Length is only a hint: missing or lying values still stop at maxBytes.
 */
export async function readRequestBytes(request: Request, maxBytes: number): Promise<Buffer> {
  const declared = request.headers.get('content-length');
  if (declared != null && declared !== '') {
    const n = Number(declared);
    if (Number.isFinite(n) && n > maxBytes) {
      try {
        await request.body?.cancel();
      } catch {
        /* ignore */
      }
      throw new RequestBodyTooLargeError();
    }
  }

  const body = request.body;
  if (!body) return Buffer.alloc(0);

  const reader = body.getReader();
  const chunks: Buffer[] = [];
  let total = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value || value.byteLength === 0) continue;
      total += value.byteLength;
      if (total > maxBytes) {
        throw new RequestBodyTooLargeError();
      }
      chunks.push(Buffer.from(value));
    }
  } catch (err) {
    try {
      await reader.cancel();
    } catch {
      /* ignore */
    }
    throw err;
  }

  return Buffer.concat(chunks, total);
}

/** Parse multipart/form-data from a body that was already bounded in memory. */
export async function formDataFromLimitedBody(
  request: Request,
  maxBytes: number,
): Promise<FormData> {
  const bytes = await readRequestBytes(request, maxBytes);
  const headers = new Headers();
  const contentType = request.headers.get('content-type');
  if (contentType) headers.set('content-type', contentType);
  const copy = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(copy).set(bytes);
  const replay = new Request(request.url, {
    method: 'POST',
    headers,
    body: bytes.byteLength ? copy : undefined,
  });
  return replay.formData();
}
