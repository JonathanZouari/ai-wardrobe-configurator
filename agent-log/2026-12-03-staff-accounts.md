# 2026-12-03: Staff accounts via the CLI, and the first account

## Asked
New branch for authentication through the Supabase CLI, plus an email and temporary password for the
first sign-in.

## Found
Staff sign-in already exists on dev (PR #17: Supabase Auth password grant through the API, with an active
`staff_profiles` check). It was missing two things on the owner's project `wardrobe-dev`
(`cnqvucjurkpxwpbgqxhz`):
1. The auth settings in `supabase/config.toml` had never been pushed there. Self sign-up was open and the
   minimum password length was 6.
2. There was no repeatable way to create staff, only the dashboard plus a manual SQL row.

## Done (branch `feature/staff-accounts` from dev dc772b4)
- `backend/app/staff_admin.py`: `python -m app.staff_admin --email … --name …`. It creates a confirmed Auth
  user through the Admin API and inserts or reactivates `staff_profiles` with a parameterized query. It
  generates a 20-character temporary password that meets the policy (upper, lower, digit) and prints it
  once. SUPABASE_SECRET_KEY comes from the environment only and is never stored.
- `backend/tests/test_staff_admin.py`: password policy, request shape (mocked httpx), and the refusal message.
- README: how to create staff.
- With the owner's approval: `supabase config push --remote=cnqvucjurkpxwpbgqxhz --yes` changed only Auth:
  sign-up off, password length 12 with lower/upper/digits, and site_url/redirects to :5500. A re-diff
  showed it up to date.
- First account: the owner's own email (owner's choice), display name "Alon Hengel". The temporary password
  was given to the owner in the conversation only. It is not in Git or in any log.

## Verified
- pytest 96 passed, 5 skipped. node 8 passed.
- API: sign-in OK, /staff/me returns the display name, /staff/requests lists 3 requests, a wrong password
  gives a generic 401 message, and signup to Auth directly is `signup_disabled`.
- Edge (playwright-core): an unauthenticated staff page redirects to sign-in, and signing in shows the
  real request list. No JS errors.
- `supabase projects api-keys` masks the secret key; `--reveal` is needed.

## Open
- No password-change flow in the app. The owner should change the temporary password (Supabase dashboard
  > Authentication, or a reset email, which works because it is a real address).
- The staff header shows "Staff Member" and a "Sample data" badge, not the display name (from PR #17).
- Not pushed and no PR yet (PR #19 shows the owner cannot merge on origin).
