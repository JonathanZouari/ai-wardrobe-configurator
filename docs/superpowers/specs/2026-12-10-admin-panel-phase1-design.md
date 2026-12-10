# Admin panel, phase 1: sign-in, roles, requests, customers, audit

Status: draft for the owner's approval · 2026-12-10 · branch `feature/admin-panel`

Source of the answers: the 30-question spec artifact (https://claude.ai/artifact/EKfqthZecXXCxjCG8nZBMX)
and the conversation of 2026-12-10. Choices marked **(my call)** were proposed by Claude and accepted
as part of the approach; the owner can still change them.

## 1. Intent

The business owner and an office manager (3–5 people in all) need one place to run the business.
Today the staff area has a working request list, but the request, quotation and version pages are
examples that save nothing. Phase 1 makes that area real and replaces it with a single admin
panel. Every later phase builds on it:

| Phase | Contents |
|---|---|
| **1** | **Google sign-in, roles and permissions, requests, customer card, delete personal data, audit log** |
| 2 | Notifications and quotation delivery (email, WhatsApp), 24-hour reminder |
| 3 | Dashboard figures, Excel export, AI usage and budget, system health |
| 4 | Announcement banner, wardrobe size limits |
| 5 | Site analytics and drop-off funnel |
| 6 | Content management and a Hebrew language switch |

## 2. Goals, non-goals, anti-goals

**Goals (phase 1)**
- Sign in with Google. Only people invited from the panel get in.
- Three roles: Owner, Manager and Staff. The Owner chooses which permissions each role has.
- One requests screen:
  - filter by status and date;
  - status changes between `new`, `under_review`, `quoted` and `closed`;
  - one assigned person per request;
  - internal notes;
  - a manually entered price, saved as a draft quotation.
- Customer card: the requests that share a phone number or an email address.
- Phone and email are shown only to the person assigned to the request and to anyone with the "all contacts" permission.
- "Delete personal details" button: removes name, phone, email and customer notes, and keeps the
  design and the quotation figures for the 7-year retention period.
- Audit log of sensitive actions:
  - assignment;
  - deletion of personal details;
  - role and permission changes;
  - price changes;
  - user invites and deactivations.

  Status changes are already recorded in `request_events`.
- The old pages under `frontend/staff/` send people on to the matching admin pages.

**Non-goals (later phases)**
- Sending quotations, notifications, reminders, dashboard figures, Excel export, AI monitoring,
  system health, the banner, size limits, analytics, content management and the language switch.

**Anti-goals: phase 1 fails if any of these happens, even if everything else works**
- A staff member sees a customer's phone or email for a request that is not assigned to them, through the UI or the API.
- Any permission check happens only in the browser.
- Deleting personal details also deletes the design or the price history.
- The submitted customer version can be changed.

## 3. Constraints

- **Stack (PRD 7.1):**
  - static HTML;
  - the compiled Tailwind `css/styles.css` plus a page stylesheet;
  - plain ES modules;
  - FastAPI;
  - Supabase Postgres and Auth.

  No new frontend framework or build step.
- **Server-side authorisation (PRD 2):** every admin endpoint resolves the user, then the role, then the
  permission. The browser never talks to the database. Existing pattern: `current_staff` in
  `backend/app/api/staff.py`.
- **Database:**
  - RLS stays on, and access stays with `service_role`, as in `20261203170328_initial_schema.sql`.
  - Schema changes come as a new migration.
  - `design_versions` stays immutable.
- **Customer-facing site:** stays in English. The panel is English in phase 1; the language switch comes in phase 6.
- **PRD updates:** the PRD must record these as scope changes, as was done for the apartment tour:
  - roles (section 2 approves no separate admin hierarchy);
  - the customer card (section 1.3 excludes a full CRM; this is a lighter grouping).
- **Local development:** `backend/.env` has no `DATABASE_URL`, `SUPABASE_URL` or key, and Docker is not
  installed, so a full local run needs the project's Supabase values (see section 8).

## 4. Approaches

| | Approach | Trade-off |
|---|---|---|
| **A (chosen)** | New `frontend/admin/` pages in the site's own stack, with FastAPI endpoints doing all checks | Same look, tests and deployment. More hand-written UI. |
| B | React admin app | Quicker for a rich UI, but adds a second toolchain and departs from the PRD stack. |
| C | Off-the-shelf tool (Retool, Supabase Studio) | Quick to set up. Per-request contact hiding and audited deletion fit badly, it exposes the database directly, and it costs per user. |

The owner chose A.

## 5. Design

### 5.1 Sign-in with Google

1. `admin/sign-in.html` has a "Continue with Google" button. It goes to the API at
   `GET /api/staff/google/start`. The API sends the browser on to Supabase Auth:
   `/auth/v1/authorize?provider=google&redirect_to=<origin>/admin/callback.html`.
   The redirect target must be in an allow-list (the CORS origins).
2. Supabase returns to `admin/callback.html` with the access token in the URL fragment. The page
   reads the token, removes the fragment from history, keeps the token in `sessionStorage`, as
   password sign-in does today, and calls `GET /api/staff/me`.
3. On the server, `_profile_for_token`:
   - asks Supabase who the user is, as today;
   - if there is no active `staff_profiles` row, looks for a pending invite with the same email
     address (case-insensitive), as long as Supabase marks that email as confirmed;
   - if an invite matches, creates the profile with the invite's role and marks the invite used.
   - Otherwise the answer is 403 "This account has no staff access".
4. **(my call)** Email and password sign-in stays as a backup until Google sign-in works in
   production, and is removed later.

The owner must create a Google Cloud OAuth client and enable the Google provider in Supabase.
Claude will provide the steps.

### 5.2 Roles and permissions

**Fixed list of permissions, defined in code:**

| Key | Allows |
|---|---|
| `requests.view_all_contacts` | See phone and email on every request |
| `requests.assign` | Assign or unassign a request |
| `requests.change_status` | Move a request between statuses |
| `requests.price` | Enter or change the draft quotation price |
| `customers.delete_personal` | Delete a customer's personal details |
| `users.manage` | Invite, deactivate and change people's roles, and edit role permissions |
| `audit.view` | Read the audit log |

Every signed-in staff member can list requests, open them, see designs and add notes.

**Default roles (my call):**
- **Owner:** all permissions. There must always be at least one active Owner, and the Owner role
  always keeps `users.manage`.
- **Manager:** everything except `users.manage`.
- **Staff:** `requests.change_status` and `requests.price`.

**Tables:**
- `staff_roles (id, key, name, permissions text[], is_system)`.
- `staff_profiles` gets `role_id` (not null) and `email`.
- `staff_invites (id, email, role_id, invited_by, created_at, used_at, revoked_at)`.

A user's permissions are read on every request. There is no caching, so a change applies
immediately. **(my call)**

### 5.3 Requests

**List** (`admin/index.html`, the panel's home):
- columns: reference, customer, size, status, assigned person, submitted date;
- filters: status and a date range;
- newest first, 50 per page.

**Detail** (`admin/request.html?ref=`):
- **Customer:** name, plus phone and email if allowed. Otherwise the text "Contact details are
  visible to the assigned person".
- **Design:** the existing preview and its versions. The submitted version is read-only.
- **Status** control.
- **Assigned person** control.
- **Notes:** add and list.
- **Draft quotation price:** amount in ILS, including VAT, and valid-until date. It is saved in `quotations` with status `draft`.
- **History:** status changes and audited actions on this request.

**Rules on the server:**
- Contact fields are removed from the response, not just hidden in the page, unless the caller
  has `requests.view_all_contacts` or is the assigned person.
- The list and export endpoints apply the same rule.

### 5.4 Customer card

`admin/customer.html?ref=<a request reference>` lists every request with the same phone number
(digits only) or the same email (lower-case) as that request. There is no separate customer table.
**(my call)** The card follows the contact rule: without access to the starting request's contacts
there is no card.

### 5.5 Delete personal details

The button on the request and on the customer card is available with `customers.delete_personal`.
A dialog asks for confirmation and a reason.

In one transaction, on every request of that customer:
- `customer_name` becomes `Deleted customer`;
- phone, email and notes are cleared;
- `personal_deleted_at` is set.

A migration relaxes the `phone` and `email` checks so the fields can be null once that timestamp is set.

What stays: designs, versions, quotations, notes and status history. The audit row records who did it, when, why and
which references. It does not record the deleted values.

### 5.6 Audit log

`audit_log (id, at, actor_id, action, target_kind, target_id, detail jsonb)`. Rows are only ever
added: no update or delete grant, and a trigger rejects changes.

Actions:
- `request.assign`;
- `quotation.price`, with old and new amount;
- `customer.delete_personal`;
- `user.invite`;
- `user.deactivate`;
- `user.role_change`;
- `role.permissions_change`.

The screen `admin/audit.html` (needs `audit.view`) lists the rows newest first and filters by action.

### 5.7 People and roles screen

`admin/users.html` (needs `users.manage`):
- list of people, with role, status and last sign-in;
- invite by email with a chosen role;
- change someone's role;
- deactivate someone;
- a role editor with permission checkboxes.

The server refuses any change that would leave no active Owner, and refuses to deactivate the
caller's own account.

### 5.8 API (all under `/api/staff`, all need a signed-in staff member)

| Method and path | Permission |
|---|---|
| `GET /google/start` | none |
| `GET /me`: name, role and permissions | signed in |
| `GET /requests?status=&from=&to=&page=` | signed in, with the contact rule |
| `GET /requests/{ref}` | signed in, with the contact rule |
| `PATCH /requests/{ref}/status` | `requests.change_status` |
| `PATCH /requests/{ref}/assignee` | `requests.assign` |
| `POST /requests/{ref}/notes` | signed in |
| `PUT /requests/{ref}/quotation` | `requests.price` |
| `GET /requests/{ref}/customer` | contact rule |
| `POST /requests/{ref}/customer/delete-personal` | `customers.delete_personal` |
| `GET /users`, `POST /invites`, `PATCH /users/{id}`, `GET/PUT /roles/{id}` | `users.manage` |
| `GET /audit?action=&page=` | `audit.view` |

Status and assignment updates carry the value the client last saw. If it has changed since,
the server answers 409, so two people cannot silently overwrite each other.

### 5.9 Look

- The panel shares the site's header style.
- A left navigation lists Requests, People and roles, and Audit log. A link shows only when the
  person has its permission; the server still enforces every permission.
- Layout is for desktop first and still usable at tablet width.
- The accessibility widget is kept (`js/a11y.js`).

## 6. Testing

- **pytest**, using the fake store and fake auth patterns in `tests/test_staff.py`:
  - every permission is checked: allowed, refused, and contact fields removed;
  - an invite turns into a profile;
  - the last Owner is protected;
  - deleting personal details clears the fields and keeps the rest, and writes an audit row;
  - an out-of-date status or assignee answers 409.
- **node tests** for the pure frontend helpers: filters, masking display, and permission-driven navigation.
- **Migration:** apply it to a fresh database: `supabase db reset` locally, or a Supabase branch.
- **End to end in a browser:**
  1. sign in;
  2. invite a person;
  3. change a role's permissions;
  4. assign a request and see contacts appear for that person only;
  5. set a price;
  6. delete personal details;
  7. see the audit rows.

## 7. Left to the builder

- Page layout details, empty states and paging controls.
- Exact error texts, which follow the existing style.
- Index choices for the new tables.

## 8. Open: needs the owner

1. **A database to develop against.** Either:
   - the Supabase project's values for `backend/.env` (`DATABASE_URL`, `SUPABASE_URL`,
     `SUPABASE_PUBLISHABLE_KEY`), preferably a Supabase development branch, not production; or
   - installing Docker so a local Supabase can run.

   Without one, the end-to-end check is limited to fakes.
2. **Google Cloud OAuth client** for Google sign-in. This can come later: the backup password sign-in works until then.
