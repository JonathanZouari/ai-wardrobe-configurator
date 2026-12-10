# Admin panel phase 1: implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the example staff pages with a real admin panel. It has:
- Google and password sign-in, limited to invited people;
- three roles with permissions the Owner can edit;
- requests: status, assignee, notes and a draft price;
- a customer card;
- deletion of personal details;
- an audit log.

**Architecture:**
- **Server:** FastAPI routers under `/api/staff`. Each one resolves the signed-in person, then the person's role permissions, then answers or refuses.
- **Data:** a new `AdminStore` repository talks to Supabase Postgres, and the `service_role` grant model is unchanged.
- **Pages:** `frontend/admin/*.html` in the site's static stack, with one ES module per page and a shared `admin/session.js`.

**Tech stack:** FastAPI, Pydantic v2, psycopg 3, Supabase Postgres and Auth, static HTML with compiled Tailwind, plain ES modules, pytest, `node --test`.

**Spec:** `docs/superpowers/specs/2026-12-10-admin-panel-phase1-design.md`

## Global constraints

- All admin endpoints are under `/api/staff`. Every one except `/sign-in` and `/google/start` requires a bearer token and an active `staff_profiles` row.
- Permission keys are exactly:
  - `requests.view_all_contacts`
  - `requests.assign`
  - `requests.change_status`
  - `requests.price`
  - `customers.delete_personal`
  - `users.manage`
  - `audit.view`
- The default roles are:
  - `owner`: all permissions;
  - `manager`: all except `users.manage`;
  - `staff`: `requests.change_status` and `requests.price`.
- There is always at least one active person whose role has `users.manage`. The `owner` role always keeps `users.manage`.
- Contact fields (`email`, `phone`) are left out of every response unless the caller has `requests.view_all_contacts` or is the request's `assigned_to`.
- Request statuses are `new`, `under_review`, `quoted` and `closed` (the existing enum).
- Deleting personal details:
  - sets `customer_name = 'Deleted customer'`;
  - sets `phone`, `email` and `customer_notes` to null;
  - sets `personal_deleted_at` to the current time.
- The audit log is insert-only. Its actions are:
  - `request.assign`
  - `quotation.price`
  - `customer.delete_personal`
  - `user.invite`
  - `user.deactivate`
  - `user.role_change`
  - `role.permissions_change`
- Admin UI text is English. Every value from the API is written with `textContent`, never `innerHTML`.
- Paging is 50 rows a page and lists are newest first.
- Never commit `backend/.env`. The development database is the Supabase project `wardrobe-dev` (ref `ctfayzdpqkoxdyyjonrz`).

## Review focus

1. **Two people change the same request at once.** The second change gets 409 with "This request changed. Reload to see the latest." Test in Task 4.
2. **Deleting personal details twice, or on a request that is already deleted.** The second call does nothing and returns 200, and no duplicate audit row is written. Test in Task 5.
3. **An Owner demotes or deactivates the last person with `users.manage`, including themselves.** The server answers 409 "At least one active owner is required". Test in Task 6.
4. **Invite email case and whitespace** (`" Dana@Example.com "`). It matches the Google account `dana@example.com`. Test in Task 3.
5. **A Staff member opens a request through `?ref=` that is not assigned to them.** The page loads without contact details, and the customer card answers 403. Test in Task 5 (API) and Task 8 (page).

---

### Task 1: Database migration

**Files:**
- Create: `supabase/migrations/<timestamp>_admin_panel.sql`, made with `supabase migration new admin_panel`
- Test: `backend/tests/test_admin_db.py`, which runs only when `TEST_DATABASE_URL` is set (same pattern as `tests/test_drafts.py:72`)

**Interfaces:**
- Produces:
  - Table `staff_roles(id uuid pk, key text unique, name text, permissions text[] not null, is_system boolean)`, seeded with `owner`, `manager` and `staff`.
  - `staff_profiles` gains `role_id uuid not null references staff_roles` (existing rows backfilled to `owner`), `email text`, and `last_sign_in_at timestamptz`.
  - Table `staff_invites(id, email text not null, role_id, invited_by, created_at, used_at, revoked_at)`, with a unique index on `lower(email)` where `used_at is null and revoked_at is null`.
  - `quotation_requests` gains `assigned_to uuid references staff_profiles` and `personal_deleted_at timestamptz`. The `phone` and `email` checks become `(personal_deleted_at is not null and phone is null) or <old check>`, and the same for `email`.
  - Table `audit_log(id bigint identity pk, at timestamptz default now(), actor_id uuid references staff_profiles, action text not null check (action in (...7 actions)), target_kind text, target_id text, detail jsonb default '{}')`, plus a trigger `reject_change` on update or delete.
  - RLS is enabled on the new tables, they are revoked from `anon` and `authenticated`, and granted to `service_role`.

- [ ] **Step 1: Write the failing tests:**
  - `test_audit_log_rejects_update`: an update raises `psycopg.errors.RaiseException`.
  - `test_deleted_request_may_have_null_contacts`: setting `personal_deleted_at = now(), phone = null, email = null` succeeds.
  - `test_live_request_still_needs_contacts`: setting a null phone without `personal_deleted_at` raises `CheckViolation`.
  - `test_default_roles_seeded`: the role keys are `{'owner','manager','staff'}`, and the owner has all 7 permissions.
- [ ] **Step 2: Run the tests.** Run `TEST_DATABASE_URL=<dev url> .venv/bin/python -m pytest tests/test_admin_db.py -q`. Expected: FAIL, because the tables and columns are missing.
- [ ] **Step 3: Write the migration.** Follow the style of `20261203170328_initial_schema.sql`.
- [ ] **Step 4: Apply it to the dev project.** Run `supabase db push --remote --yes` and rerun Step 2. Expected: 4 passed. Then run `supabase db advisors --remote`: no new security warnings.
- [ ] **Step 5: Commit** with the message `feat(db): roles, invites, assignment, personal deletion and audit log`.

### Task 2: Permissions

**Files:**
- Create: `backend/app/domain/permissions.py`
- Test: `backend/tests/test_permissions.py`

**Interfaces:**
- Produces:
  - `PERMISSIONS: tuple[str, ...]`, which holds the 7 keys in the order given under Global constraints.
  - `DEFAULT_ROLES: dict[str, frozenset[str]]`
  - `can(permissions: frozenset[str], key: str) -> bool`, which raises `ValueError` for an unknown key.
  - `sees_contacts(permissions, staff_id: str, assigned_to: str | None) -> bool`
  - `validate_role_permissions(role_key: str, permissions: list[str]) -> frozenset[str]`, which raises `ValueError` for an unknown key, or when `owner` loses `users.manage`.

- [ ] **Step 1: Write the failing tests:**
  - `test_staff_sees_contacts_only_when_assigned`: true for `(STAFF, "s1", "s1")`, false for `(STAFF, "s1", "s2")` and for `(STAFF, "s1", None)`.
  - `test_manager_sees_all_contacts`
  - `test_owner_cannot_lose_users_manage`
  - `test_unknown_permission_rejected`
- [ ] **Step 2: Run the tests.** Run `.venv/bin/python -m pytest tests/test_permissions.py -q`. Expected: FAIL (ImportError).
- [ ] **Step 3: Implement the module.**
- [ ] **Step 4: Run the tests again.** Expected: PASS.
- [ ] **Step 5: Commit** with the message `feat: staff permissions`.

### Task 3: Signed-in person with role, invites and Google start

**Files:**
- Modify: `backend/app/repositories/staff.py`. `StaffProfile` gains `role_key: str`, `permissions: frozenset[str]` and `email: str | None`. `active_profile` joins `staff_roles`. Add `claim_invite(user_id: str, email: str, display_name: str) -> StaffProfile | None`, which runs in one transaction: it finds an open invite by `lower(trim(email))`, inserts the profile, sets `used_at`, and sets `last_sign_in_at`.
- Modify: `backend/app/api/staff.py`:
  - `_profile_for_token` calls `claim_invite` when `active_profile` is None and `email_confirmed_at` is set in the Supabase user.
  - `Me` gains `role` and `permissions: list[str]`.
  - Add `require(key: str)`, a dependency factory that returns `Staff` or raises 403 "You do not have permission to do this".
  - Add `GET /google/start`, which answers 307 to `{SUPABASE_URL}/auth/v1/authorize?provider=google&redirect_to=<first CORS origin>/admin/callback.html`.
- Test: extend `backend/tests/test_staff.py`. `FakeStore` gains the same methods, and `fake_auth` user JSON gains `email` and `email_confirmed_at`.

**Interfaces:**
- Consumes: Task 2 `PERMISSIONS` and `can`.
- Produces:
  - `Staff`, which is now a profile with `.permissions`;
  - `require(key)` for every later router;
  - `/api/staff/me` returns `{display_name, role, permissions}`.

- [ ] **Step 1: Write the failing tests:**
  - `test_me_returns_role_and_permissions`
  - `test_invited_google_user_becomes_staff_on_first_sign_in`: the invite is for `" Dana@Example.com "`, the Supabase user is `dana@example.com`, and `/me` answers 200 with role `staff`.
  - `test_unconfirmed_email_does_not_claim_invite`: 403.
  - `test_require_refuses_missing_permission`: a route using `require("users.manage")` gives a Staff user 403.
  - `test_google_start_redirects_to_supabase`: the 307 Location starts with `https://auth.test/auth/v1/authorize?provider=google` and has `redirect_to=http%3A%2F%2Flocalhost%3A5500%2Fadmin%2Fcallback.html`.
- [ ] **Step 2: Run the tests.** Run `.venv/bin/python -m pytest tests/test_staff.py -q`. Expected: the new tests FAIL.
- [ ] **Step 3: Implement the changes.**
- [ ] **Step 4: Run the full suite.** Run `.venv/bin/python -m pytest -q`. Expected: all pass.
- [ ] **Step 5: Commit** with the message `feat: staff roles in sign-in, invites and Google start`.

### Task 4: Requests API

**Files:**
- Create: `backend/app/repositories/admin.py`, holding `AdminStore(connect)`.
- Create: `backend/app/api/admin_requests.py`, a router included in `app/main.py` under `/api/staff`.
- Modify: `backend/app/main.py`, which builds `AdminStore(pool.connection)` into `app.state.admin_store` and accepts an `admin_store=` argument for tests.
- Test: `backend/tests/test_admin_requests.py`, with a `FakeAdminStore` kept in memory.

**Interfaces:**
- Consumes: `require` and `Staff` from Task 3, and `sees_contacts` from Task 2.
- Produces these `AdminStore` methods (each write records its audit row in the same transaction):
  - `list_requests(status: str | None, date_from: date | None, date_to: date | None, page: int) -> tuple[list[RequestRow], int]`, where the int is the total.
  - `get_request(ref: str) -> RequestDetail | None`
  - `set_status(ref, expected: str, new: str, staff_id) -> str`, which returns the new status or raises `Conflict`.
  - `set_assignee(ref, expected: str | None, new: str | None, staff_id) -> None`
  - `add_note(ref, staff_id, body: str) -> Note`
  - `save_price(ref, staff_id, amount: Decimal, includes_vat: bool, valid_until: date | None) -> Quotation`, which upserts the latest `draft` quotation on the request's current design version.
- Produces these Pydantic responses:
  - `RequestRow`: `email` and `phone` are `str | None`, and gain `assigned_to` and `assigned_name`.
  - `RequestDetail`: the row, plus `customer_notes`, `design` (current version JSON), `notes`, `history` (status events and audit rows for this request) and `quotation`.
- Produces these endpoints:
  - `GET /requests?status=&from=&to=&page=`, which answers `{rows, total, page}`.
  - `GET /requests/{ref}`
  - `PATCH /requests/{ref}/status {expected, status}`
  - `PATCH /requests/{ref}/assignee {expected, staff_id}`
  - `POST /requests/{ref}/notes {body}`, where the body is 1–5000 characters.
  - `PUT /requests/{ref}/quotation {amount, includes_vat, valid_until}`

- [ ] **Step 1: Write the failing tests:**
  - `test_staff_list_hides_contacts_on_unassigned_rows`: the row assigned to the caller has contacts, and the others have `email is None and phone is None`.
  - `test_manager_list_shows_all_contacts`
  - `test_filters_and_paging`: `status=quoted` returns only quoted rows, and `page=2` returns rows 51 and up.
  - `test_status_change_needs_permission`: a role without `requests.change_status` gets 403.
  - `test_stale_status_change_conflicts`: `expected` does not match, so the answer is 409 with the Review focus 1 message.
  - `test_assign_writes_audit_row`
  - `test_price_change_audits_old_and_new_amount`: `detail == {"old": "12000.00", "new": "13500.00"}`.
  - `test_unknown_ref_is_404`
- [ ] **Step 2: Run the tests.** Run `.venv/bin/python -m pytest tests/test_admin_requests.py -q`. Expected: FAIL.
- [ ] **Step 3: Implement the store, router and wiring.** Remove the contact fields in the router, so `FakeAdminStore` stays simple.
- [ ] **Step 4: Run the full suite, then smoke-test against the dev database.** Run `.venv/bin/python -m pytest -q`: all pass. Then start the server with the dev `.env`, sign in as the dev Owner, and call `curl /api/staff/requests`. Expected: 200 with `{rows: [], total: 0}`.
- [ ] **Step 5: Commit** with the message `feat: admin requests API`.

### Task 5: Customer card and delete personal details

**Files:**
- Modify: `backend/app/repositories/admin.py`. Add:
  - `customer_requests(ref) -> list[RequestRow]`: same digits-only phone, or same lower-case email, excluding deleted rows.
  - `delete_personal(ref, staff_id, reason: str) -> list[str]`: returns the affected references, and is idempotent.
- Modify: `backend/app/api/admin_requests.py`. Add:
  - `GET /requests/{ref}/customer`
  - `POST /requests/{ref}/customer/delete-personal {reason}`, where the reason is 3–500 characters.
- Test: `backend/tests/test_admin_requests.py`

**Interfaces:**
- Consumes: Task 4's store and `sees_contacts`.
- Produces: the two endpoints, which Task 9's customer page uses.

- [ ] **Step 1: Write the failing tests:**
  - `test_customer_card_groups_by_phone_or_email`: three requests, two of which share a phone written as `050-123 4567` and `0501234567`.
  - `test_customer_card_refused_without_contact_access`: 403.
  - `test_delete_personal_clears_fields_and_keeps_design`
  - `test_delete_personal_twice_is_a_noop`: one audit row in total.
  - `test_delete_audit_has_reason_not_values`: the deleted email is nowhere in `detail`.
- [ ] **Step 2: Run the tests.** Expected: FAIL.
- [ ] **Step 3: Implement the changes.**
- [ ] **Step 4: Run the full suite.** Expected: all pass.
- [ ] **Step 5: Commit** with the message `feat: customer card and personal data deletion`.

### Task 6: People, roles, invites and audit API

**Files:**
- Modify: `backend/app/repositories/admin.py`. Add:
  - `list_people() -> list[Person]`
  - `invite(email, role_key, staff_id) -> Invite`
  - `set_person(user_id, role_key: str | None, active: bool | None, staff_id) -> Person`
  - `list_roles() -> list[Role]`
  - `set_role_permissions(role_key, permissions, staff_id) -> Role`
  - `list_audit(action: str | None, page: int) -> tuple[list[AuditRow], int]`

  The last-owner check runs inside the transaction, with `select ... for update` on `staff_profiles`.
- Create: `backend/app/api/admin_people.py`, with these endpoints:
  - `GET /users`
  - `POST /invites {email, role}`
  - `PATCH /users/{id} {role?, active?}`
  - `GET /roles`
  - `PUT /roles/{key} {permissions}`
  - `GET /audit?action=&page=`
- Test: `backend/tests/test_admin_people.py`

**Interfaces:**
- Consumes: `require("users.manage")`, `require("audit.view")`, and `validate_role_permissions`.
- Produces: the endpoints listed above, which Task 9 uses.

- [ ] **Step 1: Write the failing tests:**
  - `test_invite_needs_users_manage`
  - `test_invite_normalises_email`: a stored value of `dana@example.com`.
  - `test_last_owner_cannot_be_demoted_or_deactivated`: 409 with "At least one active owner is required".
  - `test_cannot_deactivate_yourself`
  - `test_owner_role_keeps_users_manage`: 422.
  - `test_role_change_is_audited_with_before_and_after`
  - `test_audit_filter_and_paging`
- [ ] **Step 2: Run the tests.** Expected: FAIL.
- [ ] **Step 3: Implement the changes.**
- [ ] **Step 4: Run the full suite.** Expected: all pass.
- [ ] **Step 5: Commit** with the message `feat: people, roles and audit API`.

### Task 7: Admin shell, sign-in and callback

**Files:**
- Create:
  - `frontend/admin/sign-in.html`
  - `frontend/admin/callback.html`
  - `frontend/css/admin.css`
- Create: `frontend/js/admin/session.js`, which exports:
  - `requireSession() -> Promise<{display_name, role, permissions}>`: redirects to `sign-in.html` on 401 or 403.
  - `renderNav(me, active: string)`: Requests is always shown; "People and roles" needs `users.manage`; "Audit log" needs `audit.view`.
  - `signOut()`
- Create:
  - `frontend/js/admin/sign-in.js`: Google button goes to `/api/staff/google/start`, plus the existing email and password form.
  - `frontend/js/admin/callback.js`: reads `access_token` from `location.hash`, clears it with `history.replaceState`, stores it under the existing staff token key, then goes to `index.html`.
- Create: `frontend/js/admin/format.js`, which is pure and exports:
  - `navItems(permissions) -> [{href, label}]`
  - `contactText(row) -> string`: `"Visible to the assigned person"` when the email is null.
  - `money(amount, includesVat) -> string`: `"₪13,500 incl. VAT"`.
  - `statusLabel(status) -> string`
- Modify: `frontend/js/api/client.js`. Add `staffSend(method, path, token, payload)`.
- Test: `frontend/tests/admin.test.mjs`

**Interfaces:**
- Consumes: `/api/staff/me` and `/api/staff/google/start` from Task 3.
- Produces: `requireSession`, `renderNav`, `staffSend`, and the `format.js` helpers, which Tasks 8 and 9 use.

- [ ] **Step 1: Write the failing tests:**
  - `navItems` for the staff permissions returns only Requests.
  - `navItems` for the owner returns three items.
  - `contactText` for a masked row.
  - `money(13500, true) === '₪13,500 incl. VAT'`
- [ ] **Step 2: Run the tests.** Run `node --test frontend/tests/admin.test.mjs`. Expected: FAIL.
- [ ] **Step 3: Implement the pages and modules.** Copy the header and footer markup from `frontend/staff/requests.html`, and load `js/a11y.js`.
- [ ] **Step 4: Run all node tests.** Run `node --test frontend/tests/*.test.mjs`. Expected: all pass.
- [ ] **Step 5: Commit** with the message `feat: admin shell and sign-in`.

### Task 8: Requests list and detail pages

**Files:**
- Create: `frontend/admin/index.html` and `frontend/js/admin/requests.js`:
  - a table of reference, customer, contact, size, status, assigned person and submitted date;
  - a status select and from/to date inputs;
  - Previous and Next buttons;
  - the filters are kept in the URL query.
- Create: `frontend/admin/request.html` and `frontend/js/admin/request.js`:
  - customer block;
  - design preview, reusing `js/three/wardrobe.js` the way `staff/request.html` does now;
  - status and assignee selects, disabled without the permission;
  - notes list and form;
  - price form;
  - history list.

  On a 409 the page shows the server message and a Reload button.
- Test: Playwright end-to-end script in the scratchpad (not committed), run against the dev database.

**Interfaces:**
- Consumes: Task 4's endpoints, and Task 7's `requireSession`, `renderNav`, `staffSend` and `format.js`.

- [ ] **Step 1: Seed the dev database.** Create two requests through the real customer flow (`/api/drafts`, then `/api/requests`) and one Staff-role person through an invite.
- [ ] **Step 2: Implement both pages.**
- [ ] **Step 3: Check in the browser, end to end.**
  - As Owner: filter by status, open a request, assign it to the Staff person, change the status, add a note, and set the price to 13,500.
  - As the Staff person: the assigned request shows contacts, the other shows "Visible to the assigned person", and the status select works.
  - Expected: all steps pass, with no console errors.
- [ ] **Step 4: Run all suites.** Expected: all pass.
- [ ] **Step 5: Commit** with the message `feat: admin requests pages`.

### Task 9: Customer, people and audit pages, and the old staff pages

**Files:**
- Create: `frontend/admin/customer.html` and `frontend/js/admin/customer.js`:
  - the customer's requests;
  - "Delete personal details" with a dialog that has a reason field, confirm and cancel; Escape closes it and focus returns to the button.
- Create: `frontend/admin/users.html` and `frontend/js/admin/users.js`:
  - people table with role select and Deactivate;
  - invite form;
  - role permissions grid with checkboxes, where the owner's `users.manage` checkbox is disabled.
- Create: `frontend/admin/audit.html` and `frontend/js/admin/audit.js`: action filter and paging.
- Modify: `frontend/staff/*.html`. Each page becomes a short page that redirects with `<meta http-equiv="refresh">` to its admin equivalent (`requests` → `index`, `request` → `request`, `sign-in` → `sign-in`, `quotation` and `versions` → `index`), and keeps a plain link. Remove `frontend/js/staff/*.js` except anything another page imports. Check with `grep -r "js/staff/" frontend`.
- Modify: the footer link "Staff sign in" on the customer pages points to `admin/sign-in.html`.

**Interfaces:**
- Consumes: the endpoints of Tasks 5 and 6, and the helpers of Task 7.

- [ ] **Step 1: Implement the pages and redirects.**
- [ ] **Step 2: Check in the browser, end to end.**
  - Invite a person.
  - Change the manager role's permissions, then sign in as the manager and see the change take effect.
  - Delete a customer's personal details, and see "Deleted customer" in the list.
  - The audit log shows the assignment, price, role change, invite and deletion rows.
  - Demoting the only Owner shows the 409 message.
  - Old `staff/requests.html` lands on `admin/index.html`.
- [ ] **Step 3: Run all suites.** Expected: all pass.
- [ ] **Step 4: Commit** with the message `feat: customer, people and audit pages; staff pages move to admin`.

### Task 10: PRD, review, log and pull request

**Files:**
- Modify: `PRD.md`. Add a scope-change note in section 2 (roles and permissions approved by the product owner on 2026-12-10) and in section 1.3 (customer card grouping, not a CRM).
- Modify: `README.md`. Explain how to run the panel locally: `.env` values, the dev Owner account, and `TEST_DATABASE_URL`.
- Create: `agent-log/2026-12-10-admin-panel-phase1.md`

- [ ] **Step 1: Run the full regression.** Run `.venv/bin/python -m pytest -q`, the database tests with `TEST_DATABASE_URL`, and `node --test frontend/tests/*.test.mjs`. Expected: all pass.
- [ ] **Step 2: Run the `security-review` skill on the branch and fix what it finds.**
- [ ] **Step 3: Write the PRD, README and agent-log entries, then commit.**
- [ ] **Step 4: Open the PR.** Run `git push fork feature/admin-panel`, then `gh pr create --repo JonathanZouari/ai-wardrobe-configurator --base dev --head maordoga94-max:feature/admin-panel`.
