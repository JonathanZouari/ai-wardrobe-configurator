// Customer card: every request with the same phone or email, and deletion of personal details.
import { contactText, dateText, statusLabel } from './format.js';
import { api, can, el, flash, requireSession } from './session.js';

const ref = new URLSearchParams(window.location.search).get('ref') ?? '';
const $ = (id) => document.getElementById(id);
const dialog = $('delete-dialog');

function render(rows) {
  const first = rows.find((r) => r.reference === ref) ?? rows[0];
  $('title').textContent = first.customer_name;
  $('contact').textContent = contactText(first);
  $('rows').replaceChildren(...rows.map((r) => el('tr', {},
    el('td', {}, el('a', { class: 'ref', href: `request.html?ref=${encodeURIComponent(r.reference)}` }, r.reference)),
    el('td', { class: 'num' }, `${r.width_mm} × ${r.height_mm} × ${r.depth_mm}`),
    el('td', {}, el('span', { class: 'adm-pill', 'data-status': r.status }, statusLabel(r.status))),
    el('td', { class: 'num' }, dateText(r.submitted_at)))));
  $('delete').hidden = first.personal_deleted;
}

async function load() {
  render(await api('GET', `/api/staff/requests/${encodeURIComponent(ref)}/customer`));
}

$('delete').addEventListener('click', () => {
  $('reason').value = '';
  dialog.showModal();
  $('reason').focus();
});
$('cancel').addEventListener('click', () => dialog.close());
dialog.addEventListener('close', () => $('delete').focus());
$('delete-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const reason = $('reason').value.trim();
  if (reason.length < 3) return flash('Write the reason (at least 3 characters).', 'error');
  try {
    const { references } = await api('POST', `/api/staff/requests/${encodeURIComponent(ref)}/customer/delete-personal`, { reason });
    dialog.close();
    await load();
    flash(references.length ? `Personal details deleted on ${references.length} request(s).` : 'Already deleted.');
  } catch (error) {
    flash(error.message, 'error');
  }
  return undefined;
});

(async () => {
  const me = await requireSession('index.html');
  $('delete').disabled = !can(me, 'customers.delete_personal');
  try {
    await load();
  } catch (error) {
    $('title').textContent = error.status === 403 ? 'Contact details are hidden' : 'Could not load this customer';
    $('contact').textContent = error.message;
    $('panel').hidden = true;
  }
})();
