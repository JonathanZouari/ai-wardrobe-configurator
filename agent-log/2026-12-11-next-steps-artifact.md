# 2026-12-11: Sync branches, run the app, publish a "what's left" artifact

## Asked
1. Run the app.
2. Pull all additions and all branches from GitHub.
3. Make an artifact listing what is left to complete the site (Hebrew).

## Done
- Backend (`uvicorn --reload`, port 8000) and frontend (`http.server`, port 5500) started. Smoke:
  `/api/health` ok, `/api/catalog` and `POST /api/designs` 200, configurator page 200.
- `git fetch --all --prune`. `dev` and `main` fast-forwarded. Local tracking branches created for
  every remote branch.
- The working tree moved to `feature/onboarding-tour` outside the session. Its new requirements
  (`psycopg[binary,pool]`, `psycopg-pool`) were installed into `backend/.venv` and the backend
  restarted. The tree was then switched to `dev` (clean) to survey the code.
- Published a private artifact (Hebrew, RTL, checklist saved in the browser only):
  https://claude.ai/artifact/M2f37YhBEjWorRDt179tFq
  The source is in the session scratchpad, not in the repo.

## Assessment behind it (estimates, not measured)
Phase completion: 1 Infrastructure 55%, 2 Engine 100%, 3 Editor 90% (catalog is example data),
4 Validation 10% (next), 5 AI 70%, 6 Requests and docs 40% (no BOM or PDF; photos on an unmerged
branch), 7 Staff 35% (detail, versions and quotation pages are still examples), 8 Release 0%.

## Open
- Local `feature/supabase-persistence` was never pushed and duplicates the merged
  `feature/supabase-connection` (21 files differ). It needs a decision.
- `feature/design-photos` and `feature/docs-practice-tasks` still have no PR.
- This log entry is not committed. It belongs on a feature branch with a PR, per CLAUDE.md.
