// People and roles: invite people, change their role or access, and edit what each role may do.
import { dateText, PERMISSION_LABELS } from './format.js';
import { api, el, flash, requireSession } from './session.js';

const $ = (id) => document.getElementById(id);
let me;
let roles = [];

const roleName = (key) => roles.find((r) => r.key === key)?.name ?? key;
const roleSelect = (value, label) => el('select', { 'aria-label': label },
  ...roles.map((r) => el('option', { value: r.key, selected: r.key === value }, r.name)));

async function save(call, message) {
  try {
    await call();
    await load();
    flash(message);
  } catch (error) {
    await load().catch(() => {}); // put the controls back to what the server holds
    flash(error.message, 'error');
  }
}

function renderPeople({ people, invites }) {
  $('people').replaceChildren(...people.map((p) => {
    const select = roleSelect(p.role_key, `Role for ${p.display_name}`);
    select.addEventListener('change', () => save(() => api('PATCH', `/api/staff/users/${p.id}`, { role: select.value }),
      `${p.display_name} is now ${roleName(select.value)}.`));
    const toggle = el('button', { class: `adm-btn${p.active ? ' danger' : ''}`, type: 'button', disabled: p.id === me.id },
      p.active ? 'Deactivate' : 'Reactivate');
    toggle.addEventListener('click', () => save(() => api('PATCH', `/api/staff/users/${p.id}`, { active: !p.active }),
      `${p.display_name} ${p.active ? 'can no longer sign in' : 'can sign in again'}.`));
    return el('tr', {},
      el('td', {}, p.display_name, el('br'), el('small', { class: 'adm-muted' }, p.email ?? '')),
      el('td', {}, select),
      el('td', {}, p.active ? 'Active' : el('span', { class: 'adm-muted' }, 'Deactivated')),
      el('td', { class: 'num' }, p.last_sign_in_at ? dateText(p.last_sign_in_at) : '—'),
      el('td', {}, toggle));
  }));
  $('invites').replaceChildren(...(invites.length ? invites.map((i) => {
    const revoke = el('button', { class: 'adm-btn danger', type: 'button', style: 'float:right' }, 'Revoke');
    revoke.addEventListener('click', () => save(() => api('POST', `/api/staff/invites/${i.id}/revoke`), `Invite for ${i.email} withdrawn.`));
    return el('li', {}, revoke, i.email, el('small', {}, `${roleName(i.role_key)} · invited ${dateText(i.created_at)}`));
  })
    : [el('li', { class: 'adm-muted' }, 'No open invites.')]));
}

function renderRoles() {
  $('roles').replaceChildren(...roles.map((role) => {
    const boxes = Object.entries(PERMISSION_LABELS).map(([key, label]) => {
      const locked = role.key === 'owner' && key === 'users.manage';
      return el('label', {}, el('input', { type: 'checkbox', name: key, checked: role.permissions.includes(key), disabled: locked }),
        label, locked ? el('small', { class: 'adm-muted' }, ' (always on for the owner)') : null);
    });
    const form = el('form', { class: 'adm-panel' }, el('h2', {}, role.name), el('div', { class: 'adm-checks' }, boxes),
      el('div', { class: 'adm-actions' }, el('button', { class: 'adm-btn primary', type: 'submit' }, `Save ${role.name}`)));
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      const chosen = [...form.querySelectorAll('input:checked')].map((box) => box.name);
      save(() => api('PUT', `/api/staff/roles/${role.key}`, { permissions: chosen }), `${role.name} permissions saved.`);
    });
    return form;
  }));
}

async function load() {
  roles = await api('GET', '/api/staff/roles');
  renderPeople(await api('GET', '/api/staff/users'));
  renderRoles();
  const select = $('invite-role');
  if (!select.options.length) select.append(...roles.map((r) => el('option', { value: r.key, selected: r.key === 'staff' }, r.name)));
}

$('invite-form').addEventListener('submit', (event) => {
  event.preventDefault();
  const email = $('invite-email').value.trim();
  if (!email) return flash('Enter an email address.', 'error');
  save(async () => {
    await api('POST', '/api/staff/invites', { email, role: $('invite-role').value });
    $('invite-email').value = '';
  }, `Invite saved. ${email} can now sign in with Google.`);
  return undefined;
});

(async () => {
  me = await requireSession('users.html');
  try {
    await load();
  } catch (error) {
    $('page-error').textContent = error.status === 403 ? 'You do not have permission to manage people.' : error.message;
  }
})();
