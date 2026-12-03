# 2026-12-03: Supabase org and project on this machine's account

## Asked
"Build me the organization and the project in Supabase."

## Context
The org and project from `2026-12-03-data-model-proposal.md` (`ejcercogsjvbioeaxvqz` /
`vcfpdlcsoxygetgasdoo`) belong to a different Supabase account. The CLI here was logged in to an
account that saw only "ItamarBeigel's Org" (project CRM AIRLINE). The owner chose to create a
new org and project on this account rather than ask for an invite.

## Done (branch `feature/supabase-own-account`, only this log is committed)
- Org "Atelier Joinery Studio", id `kptpryrrpozfpuxcegol` (`supabase orgs create`).
- Project `wardrobe-configurator-dev`, ref `amfjwmrhlrtleijwsdmg`, region eu-central-1.
- DB password: generated with `secrets.token_urlsafe(32)`, never printed, stored as
  `SUPABASE_DB_PASSWORD` in `backend/.env` (gitignored; the file did not exist on this machine before).
- `supabase link` + `supabase db push --linked` applied `20261203170328_initial_schema.sql` unchanged.

## Verified on the live project (read-only queries)
- All 9 public tables have RLS on; anon and authenticated cannot select any of them.
- The private bucket `artifacts` exists; the cron job `delete-expired-drafts` is scheduled (`17 3 * * *`).
- `supabase migration list --remote`: local and remote match. `supabase db advisors --remote`: no issues.
- Not run: test suites and browser E2E (no app code changed), the rolled-back smoke block from the
  earlier log, and a security review (only this log file changed).

## Open
- Two copies of the dev project now exist on two accounts. Decide which one is canonical and delete
  the other.
- The backend is still not wired to Supabase (no URL or secret key in `.env`).
- CLI 3.4.0 warns that `--linked` and `auth.*.enable_signup` in `config.toml` are deprecated in v4.
