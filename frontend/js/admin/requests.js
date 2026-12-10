// Requests list: filters (kept in the URL), paging, contact details as the server allows.
import { STATUSES, contactText, dateText, statusLabel } from './format.js';
import { api, el, requireSession } from './session.js';

const params = new URLSearchParams(window.location.search);
const form = document.getElementById('filters');
const body = document.getElementById('rows');
const summary = document.getElementById('summary');

form.elements.status.append(...STATUSES.map((s) => el('option', { value: s }, statusLabel(s))));
for (const name of ['status', 'from', 'to']) form.elements[name].value = params.get(name) ?? '';
const page = Math.max(1, Number(params.get('page')) || 1);

function go(changes) {
  const next = new URLSearchParams(window.location.search);
  for (const [key, value] of Object.entries(changes)) {
    if (value) next.set(key, value); else next.delete(key);
  }
  window.location.search = next.toString();
}

form.addEventListener('submit', (event) => {
  event.preventDefault();
  go({ status: form.elements.status.value, from: form.elements.from.value, to: form.elements.to.value, page: '' });
});
document.getElementById('clear').addEventListener('click', () => go({ status: '', from: '', to: '', page: '' }));

function row(r) {
  const size = `${r.width_mm} × ${r.height_mm} × ${r.depth_mm}`;
  return el('tr', {},
    el('td', {}, el('a', { class: 'ref', href: `request.html?ref=${encodeURIComponent(r.reference)}` }, r.reference)),
    el('td', {}, r.customer_name, el('br'), el('small', { class: 'adm-muted' }, contactText(r))),
    el('td', { class: 'num' }, size, el('br'), el('small', { class: 'adm-muted' }, r.wardrobe_type)),
    el('td', {}, el('span', { class: 'adm-pill', 'data-status': r.status }, statusLabel(r.status))),
    el('td', {}, r.assigned_name ?? el('span', { class: 'adm-muted' }, 'Unassigned')),
    el('td', { class: 'num' }, dateText(r.submitted_at)));
}

async function load() {
  await requireSession('index.html');
  const query = new URLSearchParams({ page: String(page) });
  for (const name of ['status', 'from', 'to']) if (params.get(name)) query.set(name, params.get(name));
  try {
    const data = await api('GET', `/api/staff/requests?${query}`);
    const pages = Math.max(1, Math.ceil(data.total / data.page_size));
    summary.textContent = `${data.total} request${data.total === 1 ? '' : 's'}`;
    body.replaceChildren(...(data.rows.length ? data.rows.map(row)
      : [el('tr', {}, el('td', { colspan: 6, class: 'adm-empty' }, 'No requests match these filters.'))]));
    document.getElementById('page-text').textContent = `Page ${page} of ${pages}`;
    const prev = document.getElementById('prev');
    const next = document.getElementById('next');
    prev.disabled = page <= 1;
    next.disabled = page >= pages;
    prev.addEventListener('click', () => go({ page: String(page - 1) }));
    next.addEventListener('click', () => go({ page: String(page + 1) }));
  } catch (error) {
    body.replaceChildren(el('tr', {}, el('td', { colspan: 6, class: 'adm-empty' }, `Could not load requests: ${error.message}`)));
  }
}
load();
