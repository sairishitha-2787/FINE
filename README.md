# FINE — Finance Intelligent Ecosystem

A behavioral finance tracker that pays attention to *how you feel* when you spend, not just what you spend on.

**Live app:** https://fine-flame.vercel.app
**API:** https://fine-xqlh.onrender.com (health check: [/health](https://fine-xqlh.onrender.com/health))

> The API runs on Render's free plan, which sleeps after about 15 minutes without traffic. The first request after that can take up to a minute while it wakes up. Open `/health` once before a demo.

## What it does

- **Mood-tagged spending.** Every spend is logged with how you felt: fill it in, describe it in a sentence ("450 on Swiggy, stressed"), or scan a receipt.
- **"Was it worth it?" check-ins.** A day after a discretionary spend, Home asks whether it was Worth it, Neutral or a Regret.
- **Patterns.** An emotional spending map, your most triggering and most expensive moods, regret triggers ("You regret 75% of your Stressed shopping") and happy treats, spending by category, and calm vs emotional spending.
- **Weekly report.** This week against the same days last week, with emotions, categories and improvements. A coach card sits at the top; it shows a "try again" message until the backend's coach endpoint is added.
- **Nudges.** When you log a discretionary spend, FINE shows your own past pattern before you commit. A Chrome extension in `extension/` adds a late-night "Still want this?" card on Myntra and Amazon checkouts.
- **Your style.** In onboarding you pick brief, detailed or visual, and the charts and copy follow that choice.
- **Demo data and Log out.** An empty Home offers "Load demo data" (3 weeks of sample spends). Log out is in the sidebar on laptops, next to the avatar on phones, and in Settings.

Nudges only fire for discretionary categories (food, shopping, entertainment, personal care, gifts, groceries). Bills, health and EMI are left out on purpose. Pattern analysis runs in the browser on the full transaction list, so it needs no extra API calls.

## Data science: fraud-risk check and demo data

Both scripts live in `data/` and use synthetic data only. Details are in [data/README.md](data/README.md).

- **`data/scripts/seed_demo.py` (NumPy)** generates about 3 weeks of realistic spending with clear patterns, such as stressed late-night shopping that's usually regretted and happy dinners that are worth it. It can write a file or upload to an account through the API.
- **`data/scripts/fraud_check.py` (Pandas + NumPy)** scores every spend for risk with four rules: unusually big for its category, bursts of 3+ spends in 10 minutes, repeated amounts within 30 minutes, and spends between 1 and 5 AM. The seed data plants a few risky spends, and the check flags exactly those.

```
pip install -r data/requirements.txt
python data/scripts/seed_demo.py --out seed.json
python data/scripts/fraud_check.py seed.json
python -m pytest data/tests
```

To fill a demo account through the API (use a fresh account, since there's no delete endpoint):

```
FINE_API=http://127.0.0.1:8000 python data/scripts/seed_demo.py --email demo@example.com --password <demo account password>
```

## Tech stack

| Layer | Technology |
|---|---|
| Frontend | React 19, Vite, Tailwind CSS 4, Framer Motion, Recharts |
| Backend | FastAPI (Python 3.11) |
| Database / Auth | Supabase (Postgres, row-level security, JWT auth) |
| AI | Groq for quick fill and receipts, Gemini for receipt photos when its key is set |
| Data | NumPy, Pandas, pytest |

## Running it locally

Needs Python 3.11+, Node 18+ and a Supabase project.

**1. Database.** In the Supabase SQL Editor, run `server/schema.sql`.

**2. Backend** (runs on http://127.0.0.1:8000):

```
cd server
python -m venv venv
venv\Scripts\activate        # macOS/Linux: source venv/bin/activate
pip install -r requirements.txt
copy env.example .env        # macOS/Linux: cp env.example .env
python run.py
```

Fill in `server/.env`:

| Variable | What it is |
|---|---|
| `SUPABASE_URL` | Your Supabase project URL |
| `SUPABASE_KEY` | Your Supabase publishable key |
| `GROQ_API_KEY` | Groq key for quick fill and receipts |
| `GEMINI_API_KEY` | Gemini key for receipt photos (optional) |
| `ALLOWED_ORIGINS` | Comma-separated frontend addresses. Defaults to `http://localhost:5173,http://127.0.0.1:5173` |

Open http://127.0.0.1:8000/docs to check that it's running.

**3. Frontend** (runs on http://localhost:5173):

```
cd client
npm install
npm run dev
```

The frontend talks to `http://127.0.0.1:8000` by default. To point it elsewhere, copy `client/.env.example` to `client/.env` and set `VITE_API_URL`. Set `VITE_MOCK_PARSE=true` to use sample receipt drafts without an AI key.

**If something won't load:**

- "Something went wrong" or "Can't reach the FINE server": the backend isn't running, or an old copy is still running on port 8000. Stop it and run `python run.py` from `server/` again.
- The browser blocks requests (`OPTIONS ... 400` in the backend log): open the app at an address listed in `ALLOWED_ORIGINS`, such as http://localhost:5173.

## Deploying

**Backend on Render.** `render.yaml` describes the service, so you can use **New > Blueprint**, or set it up by hand:

- Root directory: `server`
- Build: `pip install -r requirements.txt`
- Start: `uvicorn main:app --host 0.0.0.0 --port $PORT`
- Health check: `/health`
- Environment: `SUPABASE_URL`, `SUPABASE_KEY`, `GROQ_API_KEY`, `GEMINI_API_KEY`, `ALLOWED_ORIGINS`, and `PYTHON_VERSION=3.11.11`

**Frontend on Vercel.**

- Root directory: `client` (Vite is detected automatically)
- Environment: `VITE_API_URL=https://<your-render-service>.onrender.com`
- `client/vercel.json` sends every path to `index.html`, so refreshing on a page like `/patterns` works.

The backend already accepts any `https://*.vercel.app` address. Add a custom domain to `ALLOWED_ORIGINS` if you use one. Vite bakes `VITE_API_URL` in at build time, so redeploy the frontend after changing it.

Keep keys in each platform's environment settings, never in the repo.

## Status

Built for a hackathon as a full-stack project with React, FastAPI and Supabase.
