# 2026-12-10: Admin panel phase 1 (branch `feature/admin-panel`)

## Asked
Build phase 1 of the admin panel from the approved design and plan, inline, with one independent
review at the end, then open a PR.

## Done
- **Database:** migration `supabase/migrations/20261210184902_admin_panel.sql`. It adds roles and
  permissions, invites, request assignment, deletion of personal details, and an audit log that can
  only be added to (no update, delete or truncate). Applied to the `wardrobe-dev` Supabase project.
- **API under `/api/staff`:**
  - `/me` returns the person's id, role and permissions;
  - Google sign-in start;
  - invites are claimed at the first sign-in;
  - requests: list, filters, paging, detail, status and assignee (409 on stale values), notes, draft price;
  - customer card and deletion of personal details;
  - people, invites (including revoke), role permissions, audit log.
- **Pages in `frontend/admin/`:**
  - sign-in and the Google callback;
  - requests list and request detail, with a 3D preview;
  - customer card;
  - people and roles;
  - audit log.

  The old `staff/*.html` pages redirect to the admin panel, and the footer links point to the
  admin sign-in.
- **Docs:** the PRD records the scope change (section 2 roles, section 1.3 customer card). The
  README covers the panel and Google setup.
- **Supabase settings in `config.toml`:** sign-up is on so Google can create invited users, email
  self sign-up is off, the Google provider is configured, and the admin callback is added to the
  redirect allow-list.

## Verified
- pytest: 145 passed, with `TEST_DATABASE_URL` pointing at the dev database.
- node: 23 tests passed. This is every frontend test on this branch; the apartment-tour tests are
  still in PR #25.
- Browser (Playwright, against the dev database), as Owner and as Staff:
  - filters, assignment, status, notes, price;
  - Staff sees contacts only on assigned requests;
  - stale status change gives 409;
  - invite and revoke;
  - role permission edits take effect immediately;
  - last-owner protection;
  - customer card;
  - deletion from the card and from the request page;
  - the audit log is hidden for Staff;
  - old staff links redirect.

  No console errors.
- Independent review (opus), verdict "with fixes". All 6 important findings are fixed, plus one minor
  re-graded as important, each with a test that failed first. The minor findings left for later are
  listed in the PR.
- Security review: first a targeted scan only (reported as "no findings" by mistake). Then the full
  `security-review` skill ran on 2026-12-10 over `aa7677d..HEAD`: no HIGH or MEDIUM findings. One
  configuration note: a custom role with `requests.assign` but without `requests.view_all_contacts` can
  assign itself and then see that customer's contacts; no default role has this combination.

## Decisions
- The rulings are recorded in `.superpowers/sdd/2026-12-10-admin-panel-phase1/progress.md`, which is
  git-ignored. The important ones are in the PR description:
  - DB-level tests use the real database, not fakes;
  - `customer_notes` is hidden under the same rule as contact details;
  - the palette is copied in `preview.js`;
  - invite claiming is allowed for any confirmed email.
- Dev Supabase project `wardrobe-dev` (ref `ctfayzdpqkoxdyyjonrz`):
  - test accounts `owner@wardrobe-dev.test` and `staff@wardrobe-dev.test`;
  - their passwords are kept only in the session scratchpad;
  - seeded test requests QR-2026-00102 to 00107.

## Open
- Google OAuth client: the owner must create it. The steps are in the README.
- Apply the migration to a fresh database (`supabase db reset` or a Supabase branch) before
  production. The dev database got the later migration edits applied by hand.
- Deferred minors (see the PR):
  - version mismatch between the request facts and the preview;
  - a malformed assignee id gives 500;
  - two simultaneous invites give 500;
  - a deactivated assignee shows as "Unassigned";
  - date filters use UTC days;
  - the audit screen shows ids instead of names.
- Phases 2–6 are not started.
