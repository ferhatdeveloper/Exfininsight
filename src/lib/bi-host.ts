/**
 * Public BI host’ları — same-origin proxy (Hub cookie + RetailEX merkez CORS).
 * insight.lanly.app: Mac/Vite tunnel. insight.retailex.app: Dokploy üretim.
 */

export function pageHostname(): string {
  if (typeof window === 'undefined') return '';
  return window.location.hostname;
}

/** insight / exfin BI vitrini (tunnel veya Dokploy). */
export function isInsightBiHost(hostname = pageHostname()): boolean {
  const host = String(hostname || '').toLowerCase();
  if (!host) return Boolean(import.meta.env.DEV);
  if (host === 'localhost' || host === '127.0.0.1' || host === '::1') return true;
  if (host === 'insight.lanly.app' || host === 'exfin.lanly.app') return true;
  if (host === 'insight.retailex.app') return true;
  return Boolean(import.meta.env.DEV);
}

/**
 * api.retailex.app CORS yalnızca https://retailex.app origin’ine açık.
 * Diğer BI host’ları same-origin `/__retailex-api` kullanır.
 */
export function shouldProxyRetailexMerkez(hostname = pageHostname()): boolean {
  const host = String(hostname || '').toLowerCase();
  if (Boolean(import.meta.env.DEV)) return true;
  if (!host) return false;
  if (host === 'localhost' || host === '127.0.0.1') return true;
  if (host.endsWith('.lanly.app') || host.endsWith('.trycloudflare.com')) return true;
  if (host === 'insight.retailex.app') return true;
  if (host.endsWith('.retailex.app') && host !== 'retailex.app' && host !== 'www.retailex.app') {
    return true;
  }
  return false;
}

/** Hub çağrıları BI’da tarayıcı CORS’suz same-origin `/api` üzerinden gider. */
export function shouldUseInsightSameOrigin(hostname = pageHostname()): boolean {
  return isInsightBiHost(hostname);
}
