/**
 * EXFIN realtime client — SSE + cache invalidation (no local ERP mirror).
 *
 * EventSource cannot set Authorization headers. When AUTH_REQUIRED=true on
 * the API, pass the JWT/API key as `access_token` (or `token`) query param.
 *
 * Subscribe: GET /api/v1/realtime/events?tenant=CODE&firm_no=001
 * Invalidate: POST /api/v1/realtime/invalidate
 */

export type RealtimeEventName =
  | 'cache_invalidated'
  | 'query_ready'
  | 'heartbeat'
  | 'alert_tick'
  | string;

export interface RealtimeMessage {
  event: RealtimeEventName;
  tenant_code?: string;
  firm_no?: string | null;
  ts?: number;
  payload?: Record<string, unknown>;
  [key: string]: unknown;
}

export interface RealtimeClientOptions {
  /** Base URL of EXFIN API (no trailing slash). Default: VITE_EXFIN_API_URL */
  baseUrl?: string;
  tenant: string;
  firmNo?: string;
  /**
   * JWT or API key. Appended as ?access_token= because EventSource
   * does not support custom headers.
   */
  accessToken?: string | null;
  onEvent?: (msg: RealtimeMessage, rawEvent: MessageEvent) => void;
  onError?: (err: Event) => void;
  onOpen?: () => void;
}

const DEFAULT_BASE = (
  (typeof import.meta !== 'undefined' &&
    (import.meta as ImportMeta & { env?: Record<string, string> }).env
      ?.VITE_EXFIN_API_URL) ||
  ''
).replace(/\/$/, '') || 'http://localhost:8000';

export function buildRealtimeEventsUrl(opts: {
  baseUrl?: string;
  tenant: string;
  firmNo?: string;
  accessToken?: string | null;
}): string {
  const base = (opts.baseUrl || DEFAULT_BASE).replace(/\/$/, '');
  const url = new URL(`${base}/api/v1/realtime/events`);
  url.searchParams.set('tenant', opts.tenant);
  if (opts.firmNo) url.searchParams.set('firm_no', opts.firmNo);
  if (opts.accessToken) {
    url.searchParams.set('access_token', opts.accessToken);
  }
  return url.toString();
}

export class ExfinRealtimeClient {
  private es: EventSource | null = null;
  private readonly opts: RealtimeClientOptions;

  constructor(opts: RealtimeClientOptions) {
    this.opts = opts;
  }

  get connected(): boolean {
    return this.es != null && this.es.readyState === EventSource.OPEN;
  }

  connect(): void {
    this.disconnect();
    const url = buildRealtimeEventsUrl({
      baseUrl: this.opts.baseUrl,
      tenant: this.opts.tenant,
      firmNo: this.opts.firmNo,
      accessToken:
        this.opts.accessToken ??
        (typeof window !== 'undefined'
          ? localStorage.getItem('exfin_auth_token')
          : null),
    });

    const es = new EventSource(url);
    this.es = es;

    es.onopen = () => this.opts.onOpen?.();
    es.onerror = (ev) => this.opts.onError?.(ev);

    const names: RealtimeEventName[] = [
      'cache_invalidated',
      'query_ready',
      'heartbeat',
      'alert_tick',
    ];
    for (const name of names) {
      es.addEventListener(name, (ev) => this._handle(name, ev as MessageEvent));
    }
    es.onmessage = (ev) => this._handle('message', ev);
  }

  disconnect(): void {
    if (this.es) {
      this.es.close();
      this.es = null;
    }
  }

  private _handle(name: string, ev: MessageEvent): void {
    let data: RealtimeMessage;
    try {
      const parsed = JSON.parse(String(ev.data || '{}'));
      data = {
        event: (parsed.event as string) || name,
        ...parsed,
      };
    } catch {
      data = { event: name, payload: { raw: ev.data } };
    }
    this.opts.onEvent?.(data, ev);
  }
}

/** Invalidate tenant/firm cache entries and broadcast SSE. */
export async function invalidateRealtimeCache(opts: {
  baseUrl?: string;
  tenant: string;
  firmNo?: string;
  queryId?: string;
  cacheKey?: string;
  reason?: string;
  accessToken?: string | null;
}): Promise<Record<string, unknown>> {
  const base = (opts.baseUrl || DEFAULT_BASE).replace(/\/$/, '');
  const token =
    opts.accessToken ??
    (typeof window !== 'undefined'
      ? localStorage.getItem('exfin_auth_token')
      : null);

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'X-Tenant-Code': opts.tenant,
  };
  if (opts.firmNo) headers['X-Firm-No'] = opts.firmNo;
  if (token) headers.Authorization = `Bearer ${token}`;

  const res = await fetch(`${base}/api/v1/realtime/invalidate`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      tenant_code: opts.tenant,
      firm_no: opts.firmNo,
      query_id: opts.queryId,
      cache_key: opts.cacheKey,
      reason: opts.reason,
    }),
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`invalidate failed: ${res.status} ${text}`);
  }
  return res.json();
}
