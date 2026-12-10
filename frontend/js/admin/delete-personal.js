// "Delete personal details" dialog, used on the request page and on the customer card.
import { api, flash } from './session.js';

export function wireDeletePersonal(ref, onDone) {
  const $ = (id) => document.getElementById(id);
  const dialog = $('delete-dialog');
  $('delete').addEventListener('click', () => {
    $('reason').value = '';
    dialog.showModal();
    $('reason').focus();
  });
  $('cancel').addEventListener('click', () => dialog.close());
  dialog.addEventListener('close', () => { if (!$('delete').hidden) $('delete').focus(); });
  $('delete-form').addEventListener('submit', async (event) => {
    event.preventDefault();
    const reason = $('reason').value.trim();
    if (reason.length < 3) return flash('Write the reason (at least 3 characters).', 'error');
    try {
      const { references } = await api('POST', `/api/staff/requests/${encodeURIComponent(ref)}/customer/delete-personal`, { reason });
      dialog.close();
      await onDone();
      flash(references.length ? `Personal details deleted on ${references.length} request(s).` : 'Already deleted.');
    } catch (error) {
      flash(error.message, 'error');
    }
    return undefined;
  });
}
