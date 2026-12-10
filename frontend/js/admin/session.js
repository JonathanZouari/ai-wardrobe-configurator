// Admin session: the Supabase access token lives in this tab only (sessionStorage) and expires with
// it (one hour). Every admin page calls requireSession() first; the server checks every call again.
import { staffGet, staffSend, staffSignOut } from '../api/client.js';
import { navItems } from './format.js';

const KEY = 'staff_session';

export function saveSession(token, expiresIn) {
  sessionStorage.setItem(KEY, JSON.stringify({ token, expiresAt: Date.now() + Number(expiresIn) * 1000 }));
}

function load() {
  try {
    const session = JSON.parse(sessionStorage.getItem(KEY));
    return session && session.expiresAt > Date.now() ? session : null;
  } catch (e) {
    return null;
  }
}

export function toSignIn(reason) {
  sessionStorage.removeItem(KEY);
  window.location.replace(reason ? `sign-in.html?error=${encodeURIComponent(reason)}` : 'sign-in.html');
}

function guard(error) {
  if (error.status === 401) toSignIn('expired');
  else if (error.status === 403 && error.message === 'This account has no staff access') toSignIn('no-access');
  throw error;
}

// Calls the admin API with the session's token. Returns the response's data.
export function api(method, path, payload) {
  const session = load();
  if (!session) {
    toSignIn();
    return new Promise(() => {});
  }
  const call = method === 'GET' ? staffGet(path, session.token) : staffSend(method, path, session.token, payload);
  return call.catch(guard);
}

export const can = (me, key) => me.permissions.includes(key);

export async function requireSession(active) {
  const me = await api('GET', '/api/staff/me');
  renderNav(me, active);
  return me;
}

export function renderNav(me, active) {
  const nav = document.getElementById('adm-nav');
  nav.replaceChildren(...navItems(me.permissions).map(({ href, label }) => {
    const link = document.createElement('a');
    link.href = href;
    link.textContent = label;
    if (href === active) link.setAttribute('aria-current', 'page');
    return link;
  }));
  document.getElementById('adm-user-name').textContent = me.display_name;
  document.getElementById('adm-user-role').textContent = me.role[0].toUpperCase() + me.role.slice(1);
  document.getElementById('adm-sign-out').addEventListener('click', signOut);
}

export async function signOut() {
  const session = load();
  if (session) await staffSignOut(session.token).catch(() => {});
  toSignIn();
}

// Small shared UI helpers.
export function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (key === 'class') node.className = value;
    else if (key.startsWith('on')) node.addEventListener(key.slice(2), value);
    else if (value !== undefined && value !== null && value !== false) node.setAttribute(key, value === true ? '' : value);
  }
  node.append(...children.flat().filter((child) => child !== null && child !== undefined && child !== false)
    .map((child) => (typeof child === 'object' ? child : document.createTextNode(String(child)))));
  return node;
}

export function flash(message, kind = 'ok') {
  const box = document.getElementById('adm-flash');
  box.textContent = message;
  box.dataset.kind = kind;
  box.hidden = false;
  clearTimeout(flash.timer);
  flash.timer = setTimeout(() => { box.hidden = true; }, kind === 'error' ? 8000 : 3500);
}
