import { NextResponse, type NextRequest } from 'next/server';

// Old static-site links: /play.html?cart=fight → /games/fight, /embed.html?cart=fight → /embed/fight (query dropped).
const LEGACY: Record<string, [prefix: string, fallback: string]> = { '/play.html': ['/games/', '/games'], '/embed.html': ['/embed/', '/embed/snake'] };

export function proxy(req: NextRequest) {
  const [prefix, fallback] = LEGACY[req.nextUrl.pathname];
  const cart = req.nextUrl.searchParams.get('cart');
  const url = new URL(cart && /^[a-z0-9]{1,24}$/.test(cart) ? prefix + cart : fallback, req.url);
  url.hash = req.nextUrl.hash;
  return NextResponse.redirect(url, 308);
}

export const config = { matcher: ['/play.html', '/embed.html'] };
