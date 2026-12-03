# 2026-12-03: Supabase org and tables in the owner's own account

## Asked
"Upload the project to Supabase, the organization and its tables."

## Found
The org "Atelier Joinery Studio" (`ejcercogsjvbioeaxvqz`) and project `vcfpdlcsoxygetgasdoo` from
`2026-12-03-data-model-proposal.md` were created under a different Supabase account. The CLI here is
logged in to the owner's account, which only sees "aharonrag's Org" and "CARS". `backend/.env` did
not exist on this machine.

## Done (owner chose "new org")
- New org "Atelier Joinery Studio", id `vhjkajstrlpsjrjkmstt`.
- New project `wardrobe-configurator-dev`, ref `fxxycjsatkbftjvhdavd`, region eu-central-1.
- DB password: a random value that was never printed, stored as `SUPABASE_DB_PASSWORD` in
  `backend/.env` (gitignored). The owner can reset it in the dashboard.
- `supabase link` followed by `supabase db push`, which applied
  `20261203170328_initial_schema.sql` unchanged.
- Branch `feature/supabase-own-account`, with this log as the only committed change. A PR into
  `dev` is opened for it.

## Verified on the live project (read-only queries)
- All 9 public tables exist with RLS on. anon and authenticated have no SELECT; service_role has INSERT.
- The private bucket `artifacts` exists, and the cron job `delete-expired-drafts` (`17 3 * * *`) exists.
- `supabase db advisors --remote`: no issues.
- No code changed, so neither the test suites nor the security review were run for this action.

## Open
- The older project `vcfpdlcsoxygetgasdoo` under the other account still exists. Decide which
  project is canonical.
- The backend is still not wired to Supabase (no URL or secret key in `.env`).
