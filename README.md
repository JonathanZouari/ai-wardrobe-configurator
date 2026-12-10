# AI Wardrobe Configurator

Design-to-quotation web app for a carpentry business. See [PRD.md](PRD.md) for the full specification.

## Layout

| Path | What |
|---|---|
| `frontend/` | Static pages in vanilla HTML, CSS and JavaScript (customer flow + `admin/` panel) |
| `backend/` | FastAPI application |
| `stitch/` | Raw design export from Google Stitch and the build-time design tokens |

## Branches

- `dev`: development work, will deploy to the Railway Development environment
- `main`: production, will deploy to the Railway Production environment

Railway is not connected yet. The database is Supabase (see below).

## Run locally

Backend (Python 3.13):

```bash
cd backend
python -m venv .venv
.venv/Scripts/activate        # macOS/Linux: source .venv/bin/activate
pip install -r requirements-dev.txt
cp .env.example .env
uvicorn app.main:app --reload --port 8000
pytest
```

Frontend unit tests (Node 22):

```bash
node --test frontend/tests/geometry.test.mjs
```

Health check: <http://127.0.0.1:8000/api/health>. The 3D configurator page needs the backend running: it asks `POST /api/designs` for the design it renders.

Frontend: serve the folder with any static server on port 5500 (the origin the backend allows by default):

```bash
python -m http.server 5500 --directory frontend
```

## Design assistant (voice and text)

Optional. The configurator and interior pages show an assistant panel: "Start talking" opens a
GPT-Live voice session in client-delegation mode, and the text box does the same without a microphone.
Both ask the backend agent for a proposal, which is applied only after you press Accept.

To enable it, put an OpenAI API key in `backend/.env` (never commit it) and restart the backend:

```
OPENAI_API_KEY=...
```

Without a key the panel reports that the assistant is not configured and the editor works as usual.
The microphone needs `http://localhost` / `127.0.0.1` or HTTPS. See `docs/voice-agent-decision.html`
for why this architecture was chosen.

## Database (Supabase)

Schema and decisions: `docs/data-model.html`; migrations in `supabase/migrations`
(apply with `supabase db push --linked`). The development project is `wardrobe-configurator-dev`.

The backend is the only client of the database. Set its connection string in `backend/.env`
(the session pooler URL from the Supabase dashboard, with the database password):

```
DATABASE_URL=postgresql://postgres.<ref>:<password>@aws-0-eu-central-1.pooler.supabase.com:5432/postgres?sslmode=require
```

With it, customer drafts are saved on the server (30 days, this browser only, behind an anonymous
token) and "Submit request for quotation" stores the request. Without it, drafts stay in the tab and
submission reports that saving is not available.

### Admin panel and staff sign-in

The admin panel is `frontend/admin/` (open `http://localhost:5500/admin/sign-in.html`; the old
`staff/` pages redirect there). Customers never sign in.

- **Who gets in:** people invited from *People and roles*. On their first sign-in the invite becomes a
  `staff_profiles` row with the invite's role. The first Owner is created by hand: add the user in the
  Supabase dashboard (Authentication > Add user), then insert their `staff_profiles` row with the
  `owner` role.
- **Google sign-in:** create a Google Cloud OAuth client, enable the Google provider in Supabase
  (Authentication > Providers), and add `http://localhost:5500/admin/callback.html` (and the production
  URL) to the redirect allow-list. `supabase/config.toml` sets this up: sign-up is on so Google can
  create the user on first sign-in, email self sign-up is off, and the API still refuses anyone without
  an invite. Set `SUPABASE_AUTH_EXTERNAL_GOOGLE_CLIENT_ID` and `SUPABASE_AUTH_EXTERNAL_GOOGLE_SECRET`
  before `supabase config push`.
- **Password sign-in** stays as a backup.
- **Roles and permissions** live in `public.staff_roles`; the allowed keys are in
  `backend/app/domain/permissions.py`. Every check is on the server.

The backend needs the project URL and publishable key in `backend/.env`:

```
SUPABASE_URL=https://<ref>.supabase.co
SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
```

Database tests are opt-in and roll back everything they write:

```
cd backend && TEST_DATABASE_URL=<same url> .venv/Scripts/python -m pytest -q
```

## Regenerate the stylesheet

Only needed after changing utility classes in the markup:

```bash
npx tailwindcss@3.4.17 -c stitch/tailwind.config.js -i stitch/tailwind.input.css -o frontend/css/styles.css
```
