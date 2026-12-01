# GrabCodev v3

AI-powered search over the real web: it pulls live results from DuckDuckGo/Bing,
GitHub and GitLab, then your local model (LM Studio) ranks them and fills in the
structure — stars, license, pros/cons, prices when the snippet actually has one.

## Features

- **Sources mode** — libraries, frameworks, tools, docs, APIs, databases, AI projects
- **Shopping mode** — products across stores, with price only when the page shows one
- **Real results only** — every card comes from a real search result; the model never invents URLs, prices, ratings or star counts
- **Auto model detection** — reads LM Studio's `/api/v0/models` and uses whatever model is loaded; waits for one instead of loading models behind your back
- **No client-side limits** — no timeout, no `max_tokens`, no `temperature`: LM Studio decides
- **Grades degrade, never break** — the model's JSON is an enrichment layer: if it answers with one item, the real results still fill the grid

## How it works

1. Query goes to `/api/search` (90s cache per query+mode)
2. Server fetches: GitHub API, GitLab API, DuckDuckGo Lite (with Bing HTML as the fallback when DDG throttles the IP)
3. Top 20 results go to the loaded LM Studio model (`/v1/chat/completions`, streamed by your machine, no timeout)
4. The JSON the model returns is merged with the raw results and rendered

## Tech stack

- **Frontend:** React 19 + Vite 7 + Tailwind 4 + lucide-react
- **Backend:** Node.js, http module only, zero runtime dependencies
- **AI:** LM Studio, OpenAI-compatible API on `http://127.0.0.1:1234`
- **Search:** DuckDuckGo Lite (POST) → Bing HTML fallback, GitHub REST, GitLab REST

## Quick start

```bash
# 1. LM Studio must be running with at least one model loaded (port 1234)

# 2. Build + run
build.bat
run.bat

# -> http://localhost:5173
```

Or directly:

```bash
cd client && npm install && npm run build && cd ..
node server.js
```

## API

| Route | What it returns |
| --- | --- |
| `GET /api/health` | `{ status, lm, models }` |
| `GET /api/models` | LM Studio state: `{ online, model, loadedModel, models[] }` |
| `GET /api/search?q=…&mode=sources\|shopping` | `{ results[], cached }` |
| `ALL /v1/*` | transparent proxy to LM Studio (no timeout injected) |

## Model notes

The model is auto-detected; nothing to configure. Small models (e.g. a 2B
quantized Gemma) usually answer with a single item — the UI then shows that one
ranked plus the remaining real results unranked. Bigger models rank and describe
more of the list.

## License

ISC
