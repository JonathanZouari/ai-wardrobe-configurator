import assert from 'node:assert/strict';
import test from 'node:test';

import { contactText, dateText, money, navItems, statusLabel } from '../js/admin/format.js';

const OWNER = ['audit.view', 'customers.delete_personal', 'requests.assign', 'requests.change_status',
  'requests.price', 'requests.view_all_contacts', 'users.manage'];

test('staff see only the requests link', () => {
  assert.deepEqual(navItems(['requests.change_status', 'requests.price']), [{ href: 'index.html', label: 'Requests' }]);
});

test('owners see requests, people and roles, and the audit log', () => {
  assert.deepEqual(navItems(OWNER).map((item) => item.label), ['Requests', 'People and roles', 'Audit log']);
});

test('a hidden contact says who can see it', () => {
  assert.equal(contactText({ email: null, phone: null, personal_deleted: false }), 'Visible to the assigned person');
  assert.equal(contactText({ email: null, phone: null, personal_deleted: true }), 'Personal details deleted');
  assert.equal(contactText({ email: 'd@example.com', phone: '0501234567' }), '0501234567 · d@example.com');
});

test('prices are shekels with VAT stated', () => {
  assert.equal(money('13500.00', true), '₪13,500 incl. VAT');
  assert.equal(money('980.50', false), '₪980.50 excl. VAT');
});

test('statuses read as words', () => {
  assert.equal(statusLabel('under_review'), 'Under review');
  assert.equal(statusLabel('quoted'), 'Quotation sent');
});

test('dates are short and local', () => {
  assert.equal(dateText('2026-12-03T09:05:00Z', 'UTC'), '3 Dec 2026, 09:05');
});
