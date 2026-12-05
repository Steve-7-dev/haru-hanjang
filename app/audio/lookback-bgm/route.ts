import { readFile } from 'node:fs/promises';
import path from 'node:path';

export const runtime = 'nodejs';

/** Serves the original CC0 lookback loop. Playback is started by a user tap. */
export async function GET(request: Request) {
  const file = await readFile(path.join(process.cwd(), 'assets/audio/lookback-bgm.m4a'));
  const total = file.length;
  const range = request.headers.get('range');
  if (range) {
    const match = /^bytes=(\d+)-(\d*)$/.exec(range.trim());
    if (match) {
      const start = Number(match[1]);
      const end = match[2] ? Math.min(Number(match[2]), total - 1) : total - 1;
      if (start <= end && start < total) {
        const slice = file.subarray(start, end + 1);
        return new Response(slice, {
          status: 206,
          headers: audioHeaders(slice.length, `bytes ${start}-${end}/${total}`),
        });
      }
    }
  }
  return new Response(file, { headers: audioHeaders(total) });
}

function audioHeaders(length: number, contentRange?: string): HeadersInit {
  return {
    'content-type': 'audio/mp4',
    'content-length': String(length),
    'accept-ranges': 'bytes',
    'cache-control': 'public, max-age=86400',
    ...(contentRange ? { 'content-range': contentRange } : {}),
  };
}
