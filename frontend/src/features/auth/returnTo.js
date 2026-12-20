// Only existing public app routes are valid post-auth destinations.
// The bookmarks tab still enforces ownership independently of this navigation hint.
export function safeReturnTo(value) {
  if (typeof value !== 'string' || value !== value.trim()) return '/';
  if (
    value === '/' ||
    /^\/\?sort=(latest|liked|discussed)$/.test(value) ||
    /^\/posts\/[a-f0-9]{24}(?:#comments)?$/i.test(value) ||
    /^\/users\/[a-z0-9_]{3,24}(?:\?tab=bookmarks)?$/i.test(value)
  ) {
    return value;
  }
  return '/';
}

export function authReturnTo(location) {
  if (location.pathname === '/login' || location.pathname === '/signup') {
    return safeReturnTo(location.state?.returnTo);
  }
  return safeReturnTo(location.pathname + location.search + location.hash);
}
