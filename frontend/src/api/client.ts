const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL?.replace(/\/+$/, '') || 'http://localhost:8000/api/v1';

// Mock mode is for local UI development only. It can never be enabled in a
// production build, even if VITE_USE_MOCK_API=true is set in the environment.
export const USE_MOCK_API = !import.meta.env.PROD && import.meta.env.VITE_USE_MOCK_API === 'true';

const ACCESS_TOKEN_KEY = 'vt_access_token';
const REFRESH_TOKEN_KEY = 'vt_refresh_token';

export function getStoredTokens() {
  return {
    access: localStorage.getItem(ACCESS_TOKEN_KEY) || sessionStorage.getItem(ACCESS_TOKEN_KEY),
    refresh: localStorage.getItem(REFRESH_TOKEN_KEY) || sessionStorage.getItem(REFRESH_TOKEN_KEY),
  };
}

/**
 * Stores tokens. `persist=false` keeps them only for this browser tab session
 * ("Keep me signed in" unchecked).
 */
export function setStoredTokens(access: string, refresh?: string, persist?: boolean) {
  const usePersistent = persist ?? localStorage.getItem(ACCESS_TOKEN_KEY) !== null;
  const store = usePersistent ? localStorage : sessionStorage;
  const other = usePersistent ? sessionStorage : localStorage;
  other.removeItem(ACCESS_TOKEN_KEY);
  other.removeItem(REFRESH_TOKEN_KEY);
  store.setItem(ACCESS_TOKEN_KEY, access);
  if (refresh) {
    store.setItem(REFRESH_TOKEN_KEY, refresh);
  }
}

export function clearStoredTokens() {
  [localStorage, sessionStorage].forEach((s) => {
    s.removeItem(ACCESS_TOKEN_KEY);
    s.removeItem(REFRESH_TOKEN_KEY);
  });
}

export class ApiError extends Error {
  status: number;
  data: unknown;

  constructor(message: string, status: number, data?: unknown) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.data = data;
  }
}

interface RequestOptions extends Omit<RequestInit, 'body'> {
  body?: unknown;
  skipAuth?: boolean;
}

async function refreshAccessToken(): Promise<string | null> {
  const { refresh } = getStoredTokens();
  if (!refresh) return null;

  try {
    const res = await fetch(`${API_BASE_URL}/auth/refresh/`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refresh }),
    });
    if (!res.ok) return null;
    const data = await res.json();
    if (data?.access) {
      setStoredTokens(data.access, data.refresh);
      return data.access;
    }
    return null;
  } catch {
    return null;
  }
}

export async function apiRequest<T>(
  endpoint: string,
  options: RequestOptions = {}
): Promise<T> {
  const { body, skipAuth = false, headers: customHeaders, ...rest } = options;
  const headers = new Headers(customHeaders);

  const isFormData = body instanceof FormData;
  if (!isFormData && body !== undefined && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  if (!skipAuth) {
    const { access } = getStoredTokens();
    if (access) {
      headers.set('Authorization', `Bearer ${access}`);
    }
  }

  const url = `${API_BASE_URL}${endpoint.startsWith('/') ? endpoint : `/${endpoint}`}`;
  const fetchConfig: RequestInit = {
    ...rest,
    headers,
    body: isFormData ? body : body !== undefined ? JSON.stringify(body) : undefined,
  };

  let response = await fetch(url, fetchConfig);

  if (response.status === 401 && !skipAuth) {
    const newAccess = await refreshAccessToken();
    if (newAccess) {
      headers.set('Authorization', `Bearer ${newAccess}`);
      response = await fetch(url, { ...fetchConfig, headers });
    }
  }

  const contentType = response.headers.get('content-type') || '';
  const isJson = contentType.includes('application/json');
  const payload = isJson ? await response.json().catch(() => null) : await response.text().catch(() => null);

  if (!response.ok) {
    const message =
      (payload && typeof payload === 'object' && ('detail' in payload || 'message' in payload)
        ? String((payload as Record<string, unknown>).detail || (payload as Record<string, unknown>).message)
        : null) || `Request failed with status ${response.status}`;
    throw new ApiError(message, response.status, payload);
  }

  return payload as T;
}

export async function apiDownloadBlob(endpoint: string, retryOn401 = true): Promise<Blob> {
  const headers = new Headers();
  const { access } = getStoredTokens();
  if (access) {
    headers.set('Authorization', `Bearer ${access}`);
  }
  const url = `${API_BASE_URL}${endpoint.startsWith('/') ? endpoint : `/${endpoint}`}`;
  const response = await fetch(url, { headers });

  if (response.status === 401 && retryOn401) {
    const refreshed = await refreshAccessToken();
    if (refreshed) {
      return apiDownloadBlob(endpoint, false);
    }
  }

  if (!response.ok) {
    let detail = `Download failed with status ${response.status}`;
    try {
      const errData = (await response.json()) as { detail?: string; message?: string };
      if (errData?.detail || errData?.message) {
        detail = errData.detail || errData.message || detail;
      }
    } catch {
      // Ignore non-JSON error bodies
    }
    throw new ApiError(detail, response.status);
  }

  const contentType = response.headers.get('content-type') || '';
  if (contentType.includes('application/json') || contentType.includes('text/html')) {
    throw new ApiError('Server returned an unexpected response instead of a PDF file.', response.status);
  }

  const blob = await response.blob();
  if (!blob || blob.size === 0) {
    throw new ApiError('Downloaded file is empty.', 500);
  }
  return blob;
}

export function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.rel = 'noopener';
  anchor.style.display = 'none';
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}
