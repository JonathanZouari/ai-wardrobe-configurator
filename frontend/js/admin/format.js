// Pure display helpers for the admin panel (tested in tests/admin.test.mjs).

const NAV = [
  { href: 'index.html', label: 'Requests' },
  { href: 'users.html', label: 'People and roles', needs: 'users.manage' },
  { href: 'audit.html', label: 'Audit log', needs: 'audit.view' },
];

// Links are shown by permission for convenience only; the server checks every call.
export const navItems = (permissions) => NAV.filter((item) => !item.needs || permissions.includes(item.needs))
  .map(({ href, label }) => ({ href, label }));

export function contactText(row) {
  if (row.personal_deleted) return 'Personal details deleted';
  if (!row.email && !row.phone) return 'Visible to the assigned person';
  return [row.phone, row.email].filter(Boolean).join(' · ');
}

export function money(amount, includesVat) {
  const value = Number(amount);
  const text = value.toLocaleString('en-US', { minimumFractionDigits: Number.isInteger(value) ? 0 : 2, maximumFractionDigits: 2 });
  return `₪${text} ${includesVat ? 'incl.' : 'excl.'} VAT`;
}

const STATUS = { new: 'New', under_review: 'Under review', quoted: 'Quotation sent', closed: 'Closed' };
export const STATUSES = Object.keys(STATUS);
export const statusLabel = (status) => STATUS[status] ?? status;

export function dateText(iso, timeZone) {
  const when = new Date(iso);
  const day = when.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone });
  const time = when.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone });
  return `${day}, ${time}`;
}

const ACTIONS = {
  status: 'Status changed', 'request.assign': 'Assigned', 'quotation.price': 'Price set',
  'customer.delete_personal': 'Personal details deleted', 'user.invite': 'Person invited',
  'user.deactivate': 'Access changed', 'user.role_change': 'Role changed', 'role.permissions_change': 'Role permissions changed',
};
export const actionLabel = (action) => ACTIONS[action] ?? action;
export const ACTION_KEYS = Object.keys(ACTIONS).filter((key) => key !== 'status');

export const PERMISSION_LABELS = {
  'requests.view_all_contacts': 'See every customer’s phone and email',
  'requests.assign': 'Assign requests',
  'requests.change_status': 'Change request status',
  'requests.price': 'Set the quotation price',
  'customers.delete_personal': 'Delete a customer’s personal details',
  'users.manage': 'Manage people and roles',
  'audit.view': 'Read the audit log',
};
