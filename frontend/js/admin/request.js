// One request: customer, design, status, assignee, draft price, notes and history.
// Every value from the API goes in as text. Controls without permission stay disabled; the server decides.
import { actionLabel, contactText, dateText, money, STATUSES, statusLabel } from './format.js';
import { wireDeletePersonal } from './delete-personal.js';
import { showPreview } from './preview.js';
import { api, can, el, flash, requireSession } from './session.js';

const ref = new URLSearchParams(window.location.search).get('ref') ?? '';
const path = `/api/staff/requests/${encodeURIComponent(ref)}`;
const $ = (id) => document.getElementById(id);
let me;
let request;
let names = new Map();

function conflict(error) {
  if (error.status !== 409) return flash(error.message, 'error');
  $('conflict-text').textContent = error.message;
  $('conflict').hidden = false;
  return undefined;
}
$('reload').addEventListener('click', () => window.location.reload());

function eventText(e) {
  const d = e.detail ?? {};
  if (e.kind === 'status') return `${statusLabel(d.from)} → ${statusLabel(d.to)}`;
  if (e.kind === 'request.assign') return d.to ? `to ${names.get(d.to) ?? 'a former staff member'}` : 'Unassigned';
  if (e.kind === 'quotation.price') return d.old ? `${d.old} → ${d.new}` : `Set to ${d.new}`;
  if (e.kind === 'customer.delete_personal') return `Reason: ${d.reason ?? ''}`;
  return '';
}

function renderCustomer() {
  const r = request;
  const shown = Boolean(r.email || r.phone);
  $('customer').replaceChildren(el('dl', { class: 'adm-dl' },
    el('dt', {}, 'Name'), el('dd', {}, r.customer_name),
    el('dt', {}, 'Contact'), el('dd', {}, contactText(r)),
    el('dt', {}, 'Customer note'), el('dd', { class: 'adm-note' }, r.customer_notes || (shown || r.personal_deleted ? '—' : 'Visible to the assigned person')),
    el('dt', {}, 'Submitted'), el('dd', {}, dateText(r.submitted_at))));
  $('customer-link').hidden = !shown;
  $('customer-link').href = `customer.html?ref=${encodeURIComponent(r.reference)}`;
  $('delete').hidden = r.personal_deleted || !can(me, 'customers.delete_personal');
}

function renderDesign() {
  const d = request.design;
  const sel = d.material_selections ?? {};
  $('design-facts').replaceChildren(el('dl', { class: 'adm-dl' },
    el('dt', {}, 'Type'), el('dd', {}, request.wardrobe_type),
    el('dt', {}, 'Size'), el('dd', {}, `${request.width_mm} × ${request.height_mm} × ${request.depth_mm} mm`),
    el('dt', {}, 'Finishes'), el('dd', {}, `Carcass ${sel.carcass ?? '—'}, doors ${sel.doors ?? '—'}`),
    el('dt', {}, 'Revision'), el('dd', {}, `${request.revision}`)));
  try {
    showPreview($('preview'), d);
  } catch (error) {
    $('preview').replaceChildren(el('p', { class: 'adm-empty' }, 'The 3D preview could not be drawn.'));
  }
}

function renderStatus() {
  const select = $('status');
  select.replaceChildren(...STATUSES.map((s) => el('option', { value: s, selected: s === request.status }, statusLabel(s))));
  select.disabled = !can(me, 'requests.change_status');
  $('save-status').disabled = select.disabled;
  $('status-pill').textContent = statusLabel(request.status);
  $('status-pill').dataset.status = request.status;
}

async function renderAssignee() {
  const select = $('assignee');
  const people = await api('GET', '/api/staff/assignees');
  names = new Map(people.map((p) => [p.id, p.display_name]));
  select.replaceChildren(el('option', { value: '' }, 'Unassigned'),
    ...people.map((p) => el('option', { value: p.id, selected: p.id === request.assigned_to }, p.display_name)));
  select.disabled = !can(me, 'requests.assign');
  $('save-assignee').disabled = select.disabled;
}

function renderPrice() {
  const q = request.quotation;
  const form = $('price-form');
  form.elements.amount.value = q ? Number(q.amount) : '';
  form.elements.includes_vat.checked = q ? q.includes_vat : true;
  form.elements.valid_until.value = q?.valid_until ?? '';
  $('price-now').textContent = q ? `Draft: ${money(q.amount, q.includes_vat)}` : 'No price yet.';
  for (const field of form.elements) field.disabled = !can(me, 'requests.price');
}

function renderNotes() {
  $('notes').replaceChildren(...(request.notes.length ? request.notes.map((n) => el('li', {},
    el('div', { class: 'adm-note' }, n.body), el('small', {}, `${n.author} · ${dateText(n.created_at)}`)))
    : [el('li', { class: 'adm-muted' }, 'No notes yet.')]));
}

function renderHistory() {
  $('history').replaceChildren(...(request.history.length ? request.history.map((e) => el('li', {},
    el('strong', {}, actionLabel(e.kind)), ' ', eventText(e), el('small', {}, `${e.actor ?? 'System'} · ${dateText(e.at)}`)))
    : [el('li', { class: 'adm-muted' }, 'Nothing yet.')]));
}

async function refresh() {
  request = await api('GET', path);
  document.title = `${request.reference} | Admin | Atelier Joinery Studio`;
  $('title').textContent = request.reference;
  renderCustomer();
  renderStatus();
  renderPrice();
  renderNotes();
  await renderAssignee();
  renderHistory();
}

$('save-status').addEventListener('click', async () => {
  try {
    await api('PATCH', `${path}/status`, { expected: request.status, status: $('status').value });
    flash('Status saved.');
    await refresh();
  } catch (error) { conflict(error); }
});

$('save-assignee').addEventListener('click', async () => {
  try {
    await api('PATCH', `${path}/assignee`, { expected: request.assigned_to, staff_id: $('assignee').value || null });
    flash('Assignment saved.');
    await refresh();
  } catch (error) { conflict(error); }
});

$('price-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  if (form.elements.amount.value === '') return flash('Enter an amount.', 'error');
  try {
    await api('PUT', `${path}/quotation`, {
      amount: form.elements.amount.value, includes_vat: form.elements.includes_vat.checked,
      valid_until: form.elements.valid_until.value || null,
    });
    flash('Price saved as a draft quotation.');
    await refresh();
  } catch (error) { conflict(error); }
  return undefined;
});

$('note-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const box = event.currentTarget.elements.body;
  if (!box.value.trim()) return flash('Write a note first.', 'error');
  try {
    await api('POST', `${path}/notes`, { body: box.value });
    box.value = '';
    flash('Note added.');
    await refresh();
  } catch (error) { conflict(error); }
  return undefined;
});

wireDeletePersonal(ref, refresh);

(async () => {
  me = await requireSession('index.html');
  try {
    await refresh();
    renderDesign();
    $('content').hidden = false;
  } catch (error) {
    $('title').textContent = error.status === 404 ? 'Request not found' : 'Could not load this request';
    $('load-error').textContent = error.status === 404 ? 'Check the reference and try again.' : error.message;
  }
})();
