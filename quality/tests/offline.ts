/** Hosts the local copy can't reach (the public data mirror, the analytics script): tests answer "not there". */
export const isOffline = (url: URL): boolean =>
  url.hostname === 'data.poe2filters.com' || url.hostname === 'cloudflareinsights.com' || url.hostname.endsWith('.cloudflareinsights.com');
