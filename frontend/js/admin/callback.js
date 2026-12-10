// Supabase Auth returns here after Google sign-in with the tokens in the URL fragment.
// Keep the access token for this tab, remove the fragment from history, then check access.
import { api, saveSession, toSignIn } from './session.js';

const params = new URLSearchParams(window.location.hash.slice(1));
window.history.replaceState(null, '', window.location.pathname);
const token = params.get('access_token');
if (!token) {
  toSignIn('google');
} else {
  saveSession(token, params.get('expires_in') || 3600);
  api('GET', '/api/staff/me')
    .then(() => window.location.replace('index.html'))
    .catch((error) => { if (error.status !== 401 && error.status !== 403) toSignIn('google'); });
}
