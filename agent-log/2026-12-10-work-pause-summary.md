# 2026-12-10: Work paused. Status summary

This is where work stopped. Read this first when work resumes, then the latest entries in `agent-log/`.

## Where everything is
- **Working branch:** `feature/admin-panel`.
- **Saved and pushed:** every change is committed and pushed. The working tree is clean, and no local
  branch has commits that are not on GitHub.
- **Pull requests, from the fork `maordoga94-max/ai-wardrobe-configurator` into `dev`.** Both are open
  and not merged; merging was not done, as asked.
  - **#25:** virtual tour of a typical apartment (`feature/apartment-tour`).
    https://github.com/JonathanZouari/ai-wardrobe-configurator/pull/25
  - **#28:** admin panel, phase 1 (`feature/admin-panel`).
    https://github.com/JonathanZouari/ai-wardrobe-configurator/pull/28
- **Push access:** the GitHub account `maordoga94-max` has read-only access to the main repository,
  so work is pushed to the fork remote (`fork`) and reaches `dev` through a PR.

## Completed
- **Apartment virtual tour.**
  - A typical three-room apartment with the wardrobe in the master bedroom.
  - Japandi style with real textures.
  - Walking with the mouse, a fly-in to the wardrobe, and info points.
  - Logs: `2026-12-10-apartment-tour-*.md`. PR #25.
- **Admin panel questionnaire.** 30 questions, answered by the product owner, in a Claude artifact.
  The answers are summarised in `2026-12-10-admin-panel-spec.md`.
- **Admin panel, phase 1 of 6.** Spec, plan and implementation. Log: `2026-12-10-admin-panel-phase1.md`.
  - Google sign-in for invited people only; password sign-in stays as a backup.
  - Roles Owner, Manager and Staff, with permissions the Owner can edit.
  - Requests list, request page with a 3D preview, assignment, status, notes and price.
  - Contact details hidden unless the person is allowed to see them.
  - Customer card and deletion of personal details.
  - People and roles page, invites and revoking them.
  - Audit log that can only be added to.
- **Checks on phase 1:**
  - 145 pytest tests (with the dev database) and 23 node tests pass.
  - End-to-end browser run as Owner and as Staff passed.
  - Independent code review: everything Critical or Important is fixed.
  - Full `security-review`: no High or Medium findings.

## Known problems still open
- **Before production:**
  - Create a Google OAuth client and set `SUPABASE_AUTH_EXTERNAL_GOOGLE_CLIENT_ID` and
    `SUPABASE_AUTH_EXTERNAL_GOOGLE_SECRET`, then `supabase config push`. Until then only password
    sign-in works.
  - Apply the admin panel migration to a fresh database (`supabase db reset` or a Supabase branch).
    The dev database received the later edits to it by hand.
  - Turn on leaked-password protection in the Supabase dev project (advisor warning).
- **Smaller issues deferred from the review (all listed in PR #28):**
  - The facts on the request page come from the submitted version, while the preview shows the
    current version.
  - A malformed assignee id answers 500 instead of 422.
  - Two simultaneous invites to the same address answer 500.
  - A request assigned to a deactivated person shows as "Unassigned", and saving would unassign it.
  - The date filters use UTC days instead of Asia/Jerusalem.
  - The audit page shows ids instead of names.
- **Role design note:** a custom role with `requests.assign` but without
  `requests.view_all_contacts` can assign itself to a request and then see that customer's contacts.
  No default role has this combination.
- **Branch overlap:**
  - The admin preview copies the configurator's colours into `js/admin/preview.js`. Once #25 is
    merged, switch it to `js/three/palette.js`.
  - The frontend test count on `feature/admin-panel` (23) does not include the apartment tests,
    which are in #25.

## Next steps (not started)
1. Wait for #25 and #28 to be reviewed and merged into `dev`. Fix anything a reviewer asks for on
   the same branch.
2. Do the "Before production" items above.
3. Admin panel phases 2–6, in the agreed order, each with its own spec, plan, branch and PR. They
   come from the 30 answers.
   - **Phase 2:** notifications and reminders.
     - New-request alerts by email and WhatsApp.
     - 24-hour reminder.
     - Send the quotation by system email or by WhatsApp link.
   - **Phase 3:** content management and site banner, with approval by a manager.
   - **Phase 4:** dashboard with the 7 metrics, external analytics (GA or Plausible), Excel export.
   - **Phase 5:** AI controls and alerts with an option for manual lock; daily backup.
   - **Phase 6:** system health (4 items) and switching the interface language (English by default).
4. Small fixes from the deferred list, as their own PR if the owner wants them.

## Dev environment (no secrets here)
- **Supabase dev project:** `wardrobe-dev`, ref `ctfayzdpqkoxdyyjonrz`. The CLI is linked to it.
  `backend/.env` holds its keys and is not committed.
- **Test accounts:** `owner@wardrobe-dev.test` and `staff@wardrobe-dev.test`. Their passwords were kept
  only in temporary session files and may be gone. Reset them from the Supabase dashboard
  (Authentication > Users) if needed.
- **Run the app:**
  - `cd backend && .venv/bin/uvicorn app.main:app --port 8000`
  - `python3 -m http.server 5500 --directory frontend`
  - Admin panel: `http://localhost:5500/admin/sign-in.html`
- **Database tests:** `TEST_DATABASE_URL=<DATABASE_URL from backend/.env> .venv/bin/python -m pytest -q`
