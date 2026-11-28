# BreatheWise AI – Your Personal AI Air Quality Assistant

Live Indian air-quality data (OpenAQ) plus Gemini-powered guidance for families:
dashboard, personalised recommendations, indoor-air tips, a commute planner, a chatbot and saved profiles.

**Honesty rules built into the code**
- Pollution numbers come only from real OpenAQ observations. There are no sample or hard-coded readings anywhere in the app.
- OpenAQ publishes *concentrations*, not an AQI. The AQI shown is **calculated by BreatheWise** with the India CPCB National AQI method and is labelled as calculated (not an official CPCB bulletin).
- Missing, delayed (> 3 h) or stale (> 24 h) data is labelled as such. Stale data never produces an AQI.
- Gemini is only given the measured data we fetched, and every recommendation is tagged *live measurement* or *general guidance*. If no live data exists, the server forces everything to general guidance.

---

## 1. What you need (Windows)

| Tool | Version | Check with |
|---|---|---|
| Python | 3.10 or newer | `python --version` |
| Node.js | 20.19+ or 22 LTS | `node --version` |
| VS Code | any | |

Two free API keys:

1. **OpenAQ** – register at <https://explore.openaq.org/register>, then copy your key from account settings.
2. **Gemini** – create a key at <https://aistudio.google.com/apikey>.

## 2. Run it locally (PowerShell in the VS Code terminal)

Open the `BreatheWise-AI` folder in VS Code (**File → Open Folder**), then **Terminal → New Terminal**.

### Backend (terminal 1)

```powershell
cd BreatheWise-AI
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
copy .env.example .env
```

If activation says *"running scripts is disabled"*, run this once and retry:
`Set-ExecutionPolicy -Scope CurrentUser RemoteSigned`

**Add your keys:** open the new `.env` file in the project root and replace the two placeholders:

```
OPENAQ_API_KEY=paste_your_openaq_key
GEMINI_API_KEY=paste_your_gemini_key
```

`.env` is git-ignored. Keys live only in the backend; the React code never sees them.

Start the API:

```powershell
uvicorn backend.main:app --reload --port 8000
```

Check it: <http://127.0.0.1:8000/api/health> (shows whether each key is configured, never the key itself) and the interactive docs at <http://127.0.0.1:8000/docs>.

### Frontend (terminal 2 – click the **+** in the terminal panel)

```powershell
cd BreatheWise-AI\frontend
npm install
npm run dev
```

Open <http://localhost:5173>. In development Vite proxies `/api` to `http://127.0.0.1:8000`, so there is nothing to configure and no CORS to fight.

> Start the backend **from the project root** (the folder containing `backend/`), because the app is imported as `backend.main`.

### Quick manual test
1. Search **Delhi** (or Mumbai, Pune, …) → the dashboard shows the nearest station, source, timestamp, PM2.5/PM10, pollution category and a trend chart.
2. **Refresh** forces a new fetch. **Air Quality** shows nearby stations (you can see which are stale and unused).
3. **AI Recommendations**, **Indoor**, **Commute**, **Ask BreatheWise** need the Gemini key.
4. **Profile & Settings** saves your details and shows which keys the server has.

---

## 3. Architecture

```
BreatheWise-AI/
├─ backend/                FastAPI (run as backend.main:app)
│  ├─ main.py              app, CORS, error handlers
│  ├─ config.py            env settings (.env)
│  ├─ routes/              health, air_quality, ai (recommendations/indoor/commute/chat), profile
│  ├─ services/
│  │  ├─ aqi_service.py    OpenAQ v3 client, station choice, caching, trends
│  │  ├─ naqi.py           CPCB NAQI sub-index / overall AQI maths
│  │  ├─ geocoding.py      Indian place search (Open-Meteo geocoding, no key)
│  │  ├─ gemini_service.py Google Gen AI SDK, system instruction, JSON schemas
│  │  ├─ guidance.py       rule-based fallback advice (works without Gemini)
│  │  └─ errors.py
│  ├─ models/schemas.py    request models + Gemini response schemas
│  ├─ database/db.py       SQLite profiles
│  └─ tests/               pytest suite (mocked upstream services)
├─ frontend/               React 19 + Vite + Tailwind 4 + Recharts + lucide-react
│  └─ src/  components/ pages/ services/api.js context/ hooks/
├─ .env.example   requirements.txt   render.yaml   pytest.ini
```

**Data flow:** browser → `/api/air-quality?city=` → geocode city → OpenAQ `/locations` (25 km radius) → pick the nearest **fresh, non-mobile station with PM data (reference monitors first)** → `/locations/{id}/latest` + hourly history for the 24 h/8 h averages → CPCB maths → JSON. Results are cached 10 minutes because the free OpenAQ plan allows 60 requests/minute and 2,000/hour.

**AQI method (CPCB NAQI):** sub-index per pollutant by linear interpolation in the CPCB breakpoint bands; PM2.5, PM10, NO₂, SO₂, NH₃ use 24-hour averages (≥ 16 hourly values), O₃ and CO use 8-hour averages; the overall AQI is the highest sub-index. The official rule needs ≥ 3 pollutants including a PM. When a station reports fewer, BreatheWise shows a **particulate-only index and says so**. Gas readings in ppm/ppb are converted to µg/m³ at 25 °C. OpenAQ timestamps are time-ending and are handled as such.

**Gemini:** official `google-genai` SDK, the BreatheWise system instruction, JSON responses validated against Pydantic schemas, automatic fallback to `GEMINI_FALLBACK_MODEL`. Model names change: if a model is retired, edit `GEMINI_MODEL` in `.env`.

## 4. API reference

| Method | Path | Purpose |
|---|---|---|
| GET | `/api/health` | Liveness + which integrations are configured |
| GET | `/api/locations/search?q=` | Indian place autocomplete |
| GET | `/api/air-quality?city=&refresh=` | Current observations, calculated AQI, station, source, status, guidance |
| GET | `/api/air-quality/trends?city=` | Hourly (48 h) and daily (14 d) PM2.5/PM10 history |
| POST | `/api/recommendations` | `{city, household_type, has_children, has_elderly, commute_method, outdoor_activities[], concerns[]}` |
| POST | `/api/indoor` | `{city, cooking_fuel, has_purifier, has_kitchen_chimney, smoking_indoors, …}` |
| POST | `/api/commute` | `{origin, destination, city, current_mode, days_per_week, can_carpool, …}` |
| POST | `/api/chat` | `{message, city, history[], profile?}` |
| GET / POST | `/api/profile` | Per-browser profile (`X-Profile-Id` header, random id kept in the browser) |

Errors are always `{"detail": "readable message", "code": "…"}` (e.g. 429 rate limit, 502 upstream/key problem, 503 key not configured, 404 unknown place).

## 5. Testing

```powershell
.\.venv\Scripts\Activate.ps1
python -m pytest -q          # from the project root

cd frontend
npm run build                # production build must succeed
```

The 55 backend tests run the real route and service code against mocked OpenAQ / Open-Meteo / Gemini HTTP that follow the documented response shapes: live path, stale/delayed/missing data, rate limits, bad keys, caching, model fallback, validation, CORS and profile isolation.

**Verified in development:** backend tests (55 pass), production build, and a headless-browser run of every page against the real backend with mocked upstream services (navigation, search, refresh, recommendations, indoor, commute, chat, profile persistence, no horizontal scroll at 390 px width).

**Not verifiable by the development environment** (no outbound access): live calls to OpenAQ and Gemini. Check them on your machine: set both keys, search a big city, and confirm `/api/health` shows both as configured. If OpenAQ has no fresh station near a place, the app says so instead of guessing.

## 6. Deployment

### Backend → Render
1. Push the repo to GitHub (`.env` is ignored).
2. Render → **New → Blueprint** and pick the repo (uses `render.yaml`), or create a Web Service manually:
   - Build command: `pip install -r requirements.txt`
   - Start command: `uvicorn backend.main:app --host 0.0.0.0 --port $PORT`
3. Environment variables: `OPENAQ_API_KEY`, `GEMINI_API_KEY`, `FRONTEND_ORIGINS=https://your-app.vercel.app` (exact origin, no trailing slash; comma-separate several).
4. Test `https://your-service.onrender.com/api/health`.

Render's free disk is ephemeral, so saved profiles reset on redeploy. Attach a persistent disk and point `DATABASE_PATH` at it, or move to Postgres, for production.

### Frontend → Vercel
1. Import the repo; set **Root Directory = `frontend`** (framework: Vite, build `npm run build`, output `dist`).
2. Add env var `VITE_API_BASE_URL=https://your-service.onrender.com` (no trailing slash). This value is public; never put secrets in `VITE_*` variables.
3. Deploy, then add the Vercel URL to `FRONTEND_ORIGINS` on Render. `vercel.json` already rewrites routes to `index.html`.

## 7. Limitations (be upfront in your demo)
- Coverage depends on OpenAQ stations; some places have none nearby or only stale data.
- Most stations report PM only, so the AQI is often a particulate-only estimate (labelled).
- Commute distance is straight-line, not a road route; no emissions figures are invented.
- Profiles use a random browser id, not accounts. Public AI endpoints have no rate limiting, so keep your keys' quotas in mind.
- General information only: not medical advice, no promise of protection from pollution.

## 8. Data credits
Air-quality data: [OpenAQ](https://openaq.org) and the station providers shown in the app (check licences before commercial reuse). Place search: [Open-Meteo Geocoding](https://open-meteo.com/en/docs/geocoding-api). AQI method: CPCB National AQI.
