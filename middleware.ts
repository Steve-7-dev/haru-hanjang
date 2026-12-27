import { NextResponse, type NextRequest } from 'next/server';

const SESSION_COOKIE = 'odos_session';

export function middleware(request: NextRequest) {
  if (request.nextUrl.pathname !== '/') {
    return NextResponse.next();
  }
  const hasSession = Boolean(request.cookies.get(SESSION_COOKIE)?.value);
  const url = request.nextUrl.clone();
  url.pathname = hasSession ? '/feed' : '/login';
  return NextResponse.redirect(url);
}

export const config = {
  matcher: '/',
};
