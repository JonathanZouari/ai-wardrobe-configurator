// Single place the frontend talks to the backend. Set window.APP_CONFIG.apiBaseUrl per environment.
const API_BASE_URL = window.APP_CONFIG?.apiBaseUrl ?? 'http://127.0.0.1:8000';

async function request(path, options = {}) {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    headers: { Accept: 'application/json', ...options.headers },
  });
  const body = await response.json().catch(() => null);
  if (!response.ok || !body?.success) {
    const error = new Error(body?.error ?? `Request failed (${response.status})`);
    error.status = response.status;
    throw error;
  }
  return body.data;
}

export const apiGet = (path) => request(path);

export const apiPost = (path, payload, headers = {}) => request(path, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', ...headers },
  body: JSON.stringify(payload),
});

export const getHealth = () => apiGet('/api/health');

export const getCatalog = () => apiGet('/api/catalog');

export const proposeChanges = (design, conversation) => apiPost('/api/agent/proposals', { design, conversation });

export const startVoiceSession = (sdp) => apiPost('/api/voice/session', { sdp });

// Server-side customer drafts. The token is the only key to a draft; it never goes in a URL.
const draftHeader = (token) => ({ 'X-Draft-Token': token });

export const createServerDraft = (wardrobeType, dimensions, template) => apiPost('/api/drafts', {
  wardrobe_type: wardrobeType,
  dimensions_mm: dimensions,
  template,
});

export const getServerDraft = (token) => request('/api/drafts/current', { headers: draftHeader(token) });

export const applyServerDraftOperations = (token, operations) => apiPost('/api/drafts/current/operations', { operations }, draftHeader(token));

export const restoreServerDraft = (token, design) => apiPost('/api/drafts/current/restore', { design }, draftHeader(token));
