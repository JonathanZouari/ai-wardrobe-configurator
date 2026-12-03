# 2026-12-03: Run the app on dev (new machine)

## Asked
"run the app on dev".

## Done (on `dev` at f91fbe9, no code changes, nothing committed)
- First run on this machine: created `backend/.venv`, installed `requirements-dev.txt`, and
  prepended `.env.example` to `backend/.env` (which held only `SUPABASE_DB_PASSWORD`).
- Backend `uvicorn app.main:app --port 8000`; frontend `python -m http.server 5500 --directory frontend`;
  opened `http://localhost:5500/configurator.html` in the default browser.

## Verified
- `GET /api/health` -> `{"status":"ok","environment":"development"}`; `/configurator.html` -> 200.
- Not verified: the page's rendering in the browser (not inspected), the AI assistant (no
  `OPENAI_API_KEY` on this machine).

## Open
- This log is untracked; commit it with the next feature branch.
