export const API_BASE = (import.meta.env.VITE_API_URL || '/api').replace(/\/$/, '');
export const ASSET_BASE = API_BASE === '/api' ? '' : API_BASE.replace(/\/api$/, '');

const TOKEN_KEY = 'jobify_token';

/**
 * Resolve stored asset URLs (R2/S3/Firebase HTTPS URLs or backend /uploads paths)
 * into browser-ready URLs.
 */
export function resolveAssetUrl(url) {
  if (!url) return '';
  if (/^(https?:|data:|blob:)/i.test(url)) return url;
  if (url.startsWith('/')) return `${ASSET_BASE}${url}`;
  return url;
}

export function getAuthToken() {
  localStorage.removeItem(TOKEN_KEY); // retire persistent legacy tokens
  return sessionStorage.getItem(TOKEN_KEY);
}

export function setAuthToken(token) {
  if (token) {
    sessionStorage.setItem(TOKEN_KEY, token);
  } else {
    sessionStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(TOKEN_KEY);
  }
}

export async function apiRequest(endpoint, options = {}) {
  const token = getAuthToken();
  const isFormData = options.body instanceof FormData;

  const headers = {
    ...(isFormData ? {} : { 'Content-Type': 'application/json' }),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(options.headers || {})
  };

  const response = await fetch(`${API_BASE}${endpoint}`, {
    ...options,
    headers
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.error || `Request failed (${response.status})`);
  }
  return data;
}

// Bearer credentials go to our API only, never to a cloud link from a record.
export async function fetchPrivateAsset(reference, signal) {
  const parsed = new URL(reference, window.location.origin);
  let endpoint;
  if (/^\/api\/assets\/obj-[\w-]+$/.test(parsed.pathname)) {
    endpoint = parsed.pathname.slice(4);
  } else if (/^\/uploads\/(resumes|recordings)\//.test(parsed.pathname)) {
    endpoint = `/assets/legacy?key=${encodeURIComponent(parsed.pathname.slice(9))}`;
  } else {
    endpoint = `/assets/legacy?url=${encodeURIComponent(reference)}`;
  }
  const response = await fetch(`${API_BASE}${endpoint}`, {
    headers: { Authorization: `Bearer ${getAuthToken() || ''}` }, signal, redirect: 'error'
  });
  if (!response.ok) throw new Error('File is unavailable or you do not have access.');
  if (response.headers.get('Content-Type')?.startsWith('application/json')) {
    const { downloadUrl } = await response.json();
    if (!downloadUrl || new URL(downloadUrl).protocol !== 'https:') throw new Error('Invalid download URL.');
    return downloadUrl;
  }
  return URL.createObjectURL(await response.blob());
}
