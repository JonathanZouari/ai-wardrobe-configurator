# 2026-12-03: Persist customer drafts in Supabase

## Asked
"Is dev connected to the data in Supabase?" (no), then "yes, start" connecting it.

## Done (branch `feature/supabase-drafts` from `dev`)
- Backend: `app/db/drafts.py` with `SupabaseDraftStore` (Data API over the existing httpx client,
  secret key on the `apikey` header only, per the Supabase API keys guide) and `MemoryDraftStore`
  (tests, and the fallback when `SUPABASE_URL`/`SUPABASE_SECRET_KEY` are unset).
- `app/api/drafts.py`: `POST /api/drafts` (rate-limited), `GET /api/drafts/current`,
  `POST /api/drafts/current/operations`, `POST /api/drafts/current/restore` (undo). The token travels
  in `X-Draft-Token`; the DB holds its SHA-256. Saves filter on `draft_revision` (409 on a lost race)
  and extend `expires_at` to 30 days.
- Frontend: `state/draft.js` keeps only the token in localStorage (memory fallback) and caches the
  design; `index.js` loads the saved draft asynchronously; the assistant's Undo goes through restore.
  The unused `createDesign`/`applyOperations` client calls were removed; the stateless backend
  endpoints `/designs` and `/designs/operations` remain.
- `backend/.env` on this machine now has `SUPABASE_URL` and `SUPABASE_SECRET_KEY` (written without
  printing the key). `.env.example` and README document them.

## Verified
- `pytest`: 81 passed (73 old + 8 new). `node --test frontend/tests/geometry.test.mjs`: 5 passed.
- Against the live project via the running backend: create, get, edit (rev 2), restore (rev 3, same
  components as rev 1), wrong token 404. A read-only query showed the row: state draft, origin
  customer, draft_revision = json revision = 3, 64-char hash matching the token, 30 days left.
- Headless Chrome (Playwright in the scratchpad, not a project dependency): start page with width
  2000 -> configurator; token in localStorage, nothing in sessionStorage; height changed to 2100;
  after reload both values came back from the server; the start page shows the saved width; a second
  browser context sees no draft. Opening interior.html directly creates a draft with no console errors.
  The only console error is the pre-existing favicon 404.
- Security review (sub-agent over the branch diff): no findings.

## Decisions
- No new dependency: raw httpx to PostgREST instead of supabase-py.
- Undo is a server restore saved as a new revision, so revisions only move forward.

## Open
- Not exercised in the browser: the assistant's Accept/Undo (no OpenAI key on this machine);
  covered by the API test of restore.
- About 4 test draft rows from this session remain in the dev database; the cron job removes them
  after 30 days.
- Submission (quotation_requests, design_versions) is not wired yet; review.js still goes straight
  to confirmation.
- Restore accepts any schema-valid Design for the same design_id (same trust as before); a catalog
  check belongs to phase 4 validation.
