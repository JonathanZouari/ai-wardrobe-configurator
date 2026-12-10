// Audit log: sensitive actions, newest first, filter by action, 50 a page.
import { ACTION_KEYS, actionLabel, dateText } from './format.js';
import { api, el, requireSession } from './session.js';

const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(window.location.search);
const page = Math.max(1, Number(params.get('page')) || 1);
const action = params.get('action') ?? '';
const go = (changes) => {
  const next = new URLSearchParams(window.location.search);
  for (const [key, value] of Object.entries(changes)) if (value) next.set(key, value); else next.delete(key);
  window.location.search = next.toString();
};

$('action').append(...ACTION_KEYS.map((key) => el('option', { value: key, selected: key === action }, actionLabel(key))));
$('action').addEventListener('change', () => go({ action: $('action').value, page: '' }));

const detailText = (d) => Object.entries(d ?? {}).map(([k, v]) => `${k}: ${Array.isArray(v) ? v.join(', ') : v ?? '—'}`).join(' · ');

(async () => {
  await requireSession('audit.html');
  try {
    const query = new URLSearchParams({ page: String(page) });
    if (action) query.set('action', action);
    const data = await api('GET', `/api/staff/audit?${query}`);
    const pages = Math.max(1, Math.ceil(data.total / data.page_size));
    $('rows').replaceChildren(...(data.rows.length ? data.rows.map((r) => el('tr', {},
      el('td', { class: 'num' }, dateText(r.at)), el('td', {}, r.actor ?? 'System'), el('td', {}, actionLabel(r.action)),
      el('td', {}, r.target_kind === 'request'
        ? el('a', { class: 'ref', href: `request.html?ref=${encodeURIComponent(r.target_id)}` }, r.target_id)
        : `${r.target_kind} ${r.target_id.slice(0, 8)}`),
      el('td', {}, detailText(r.detail))))
      : [el('tr', {}, el('td', { colspan: 5, class: 'adm-empty' }, 'Nothing recorded yet.'))]));
    $('page-text').textContent = `Page ${page} of ${pages}`;
    $('prev').disabled = page <= 1;
    $('next').disabled = page >= pages;
    $('prev').addEventListener('click', () => go({ page: String(page - 1) }));
    $('next').addEventListener('click', () => go({ page: String(page + 1) }));
  } catch (error) {
    $('rows').replaceChildren(el('tr', {}, el('td', { colspan: 5, class: 'adm-empty' },
      error.status === 403 ? 'You do not have permission to read the audit log.' : error.message)));
  }
})();
