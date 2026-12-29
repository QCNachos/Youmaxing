import { type NextRequest } from 'next/server';
import { updateSession } from '@/lib/supabase/middleware';

export async function middleware(request: NextRequest) {
  // Public shell contains no entries. Journal handlers authenticate each request.
  const path = request.nextUrl.pathname;
  // The local API gateway authenticates these routes. Avoid recursive auth checks.
  if (process.env.YOUMAXING_HOME === '1' && !process.env.VERCEL && /^\/(auth|rest|realtime)\/v1(\/|$)/.test(path)) return;
  if (path === '/journal.html' || path === '/api/journal' || path === '/api/journal/interpret') return;
  return updateSession(request);
}

export const config = {
  matcher: [
    /*
     * Match all request paths except for the ones starting with:
     * - _next/static (static files)
     * - _next/image (image optimization files)
     * - favicon.ico (favicon file)
     * - public folder
     */
    '/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)',
  ],
};





