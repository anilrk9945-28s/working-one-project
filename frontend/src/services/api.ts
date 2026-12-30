import axios, { AxiosRequestConfig } from 'axios';

export const API_BASE_URL = import.meta.env.VITE_API_URL || '/api';

const api = axios.create({
  baseURL: API_BASE_URL,
  timeout: 30000,
  headers: {
    'Content-Type': 'application/json',
  },
});

interface CacheEntry {
  expiresAt: number;
  data: unknown;
}

const getCache = new Map<string, CacheEntry>();
const inFlightRequests = new Map<string, Promise<unknown>>();

function buildCacheKey(url: string, params?: Record<string, unknown>): string {
  const token = localStorage.getItem('cc_token') || 'anon';
  const tokenPrefix = token.slice(-12);
  const sortedParams = params
    ? Object.keys(params)
        .sort()
        .filter((k) => params[k] !== undefined && params[k] !== '')
        .map((k) => `${k}=${String(params[k])}`)
        .join('&')
    : '';
  return `${tokenPrefix}:${url}?${sortedParams}`;
}

export function invalidateApiCache(urlPrefix?: string): void {
  if (!urlPrefix) {
    getCache.clear();
    return;
  }
  for (const key of getCache.keys()) {
    if (key.includes(urlPrefix)) {
      getCache.delete(key);
    }
  }
}

export async function cachedGet<T>(
  url: string,
  options?: {
    params?: Record<string, unknown>;
    ttlMs?: number;
    force?: boolean;
    signal?: AbortSignal;
    config?: AxiosRequestConfig;
  }
): Promise<T> {
  const ttlMs = options?.ttlMs ?? 30_000;
  const key = buildCacheKey(url, options?.params);

  if (!options?.force && ttlMs > 0) {
    const cached = getCache.get(key);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.data as T;
    }
  }

  // Deduplicate concurrent identical GET requests (when not tied to an abortable view)
  if (!options?.signal && inFlightRequests.has(key)) {
    return (await inFlightRequests.get(key)) as T;
  }

  const reqPromise = api
    .get<T>(url, {
      ...options?.config,
      params: options?.params,
      signal: options?.signal,
    })
    .then((res) => {
      if (ttlMs > 0) {
        getCache.set(key, {
          expiresAt: Date.now() + ttlMs,
          data: res.data,
        });
      }
      return res.data;
    })
    .finally(() => {
      inFlightRequests.delete(key);
    });

  if (!options?.signal) {
    inFlightRequests.set(key, reqPromise);
  }
  return reqPromise;
}

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('cc_token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  const method = (config.method || 'get').toLowerCase();
  if (['post', 'put', 'patch', 'delete'].includes(method)) {
    invalidateApiCache();
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const config = error.config as (AxiosRequestConfig & { _ccRetry?: boolean }) | undefined;
    const method = (config?.method || '').toLowerCase();
    const status = error.response?.status;
    const isTransient =
      error.code === 'ECONNABORTED' ||
      error.code === 'ERR_NETWORK' ||
      status === 502 ||
      status === 503 ||
      status === 504;

    // Retry idempotent GET requests once when waking a sleeping serverless DB/function
    if (config && method === 'get' && isTransient && !config._ccRetry) {
      config._ccRetry = true;
      await new Promise((resolve) => setTimeout(resolve, 1200));
      return api.request(config);
    }

    if (status === 401) {
      const url = config?.url || '';
      if (!url.includes('/auth/login') && !url.includes('/auth/register')) {
        localStorage.removeItem('cc_token');
        invalidateApiCache();
      }
    }
    return Promise.reject(error);
  }
);

export function isCancelError(err: unknown): boolean {
  if (axios.isCancel(err)) return true;
  if (err && typeof err === 'object' && 'code' in err && (err as { code?: string }).code === 'ERR_CANCELED') {
    return true;
  }
  return err instanceof DOMException && err.name === 'AbortError';
}

export function getErrorMessage(err: unknown, fallback = 'Something went wrong'): string {
  if (axios.isAxiosError(err)) {
    if (err.code === 'ECONNABORTED') {
      return 'Request timed out. Please check your connection and retry.';
    }
    return (
      (err.response?.data as { error?: string; message?: string })?.error ||
      (err.response?.data as { error?: string; message?: string })?.message ||
      err.message ||
      fallback
    );
  }
  if (err instanceof Error) return err.message;
  return fallback;
}

export default api;
