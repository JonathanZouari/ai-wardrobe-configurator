import { staffGoogleStartUrl, staffSignIn } from '../api/client.js';
import { saveSession } from './session.js';

const MESSAGES = {
  'no-access': 'This account has no access to the admin panel. Ask the owner to invite you.',
  expired: 'Your session ended. Sign in again.',
  google: 'Google sign-in did not finish. Try again.',
};
const errorBox = document.getElementById('sign-in-error');
const show = (message) => { errorBox.textContent = message; errorBox.hidden = false; };
const reason = new URLSearchParams(window.location.search).get('error');
if (reason) show(MESSAGES[reason] ?? MESSAGES.google);

document.getElementById('google').href = staffGoogleStartUrl();

const form = document.getElementById('password-form');
form.addEventListener('submit', async (event) => {
  event.preventDefault();
  const email = form.elements.email.value.trim();
  const password = form.elements.password.value;
  if (!email || !password) return show('Enter your email and password.');
  const button = form.querySelector('button[type="submit"]');
  button.disabled = true;
  errorBox.hidden = true;
  try {
    const session = await staffSignIn(email, password);
    saveSession(session.access_token, session.expires_in);
    window.location.replace('index.html');
  } catch (error) {
    show(error.status === 403 ? MESSAGES['no-access'] : error.message);
    button.disabled = false;
  }
});
