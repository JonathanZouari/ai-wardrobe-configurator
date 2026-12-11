# 2026-12-11: Deterministic validation engine (PRD phase 4)

## Asked
Build the rule engine, API, editor feedback and tests on `feature/validation-engine`; do not connect
it to the AI agent or request submission. Plan approved, including keeping the distance from the
ceiling on height changes and downloading a portable Node.

## Done
- `rules/example_v1.py` (all thresholds, example values), `domain/validation.py`, `domain/spec.py`
  (`spec_of` moved to avoid an import cycle).
- `POST /api/designs/validate`; `/api/designs/operations` blocks changes that add a new error.
- `add_component.nearest_free` for the Add and Duplicate buttons; `CEILING_ZONE_MM = 600`.
- Findings panel and component markers on the interior and 3D pages; static "passed" badges on
  those two pages replaced by real results.

## Verified
- pytest 136 passed, 5 skipped (database tests). Node 24 frontend tests: 19 passed.
- E2E in local headless Chrome over DevTools (the connected Chrome extension browser could not reach
  localhost): Add twice, blocked drop, full bay, sliding warnings, height 2400 to 1800, blocked
  height change; no JavaScript errors. Backend ran without the database. Drag was a synthetic drop
  event. Accepting an AI proposal was not exercised (needs an OpenAI call).

## Decisions
- The answers to the 20-question specification were all the recommended options.
- Blocking baseline is the current design re-rendered by the server, not the client's raw parts.
- Findings in API responses are capped at 200.

## Open
- Carpenters must approve every value in `rules/example_v1.py` and `CEILING_ZONE_MM`.
- Connect to the agent and to submission (submission must refuse errors).
- `review.html`, `confirmation.html`, `ai-proposal.html` still show a static "Rules: passed".

## Security review and delivery
- `security-review` skill: no high or medium findings.
- Pushed to the fork `tomerhal88-code` (no write access upstream) and opened a PR into `dev`.
