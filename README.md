# GrabCodev v3

AI-powered search over the real web: it pulls live results from DuckDuckGo/Bing,
GitHub and GitLab, then your local model (LM Studio) ranks them and fills in the
structure — stars, license, pros/cons, prices when the snippet actually has one.

## Features

- **Sources mode** — libraries, frameworks, tools, docs, APIs, databases, AI projects
- **Shopping mode** — products across stores, with price only when the page shows one
- **Real results only** — every card comes from a real API/web result; the model never invents URLs, prices, ratings or star counts
- **Sources that answer bots** — GitHub, GitLab, npm, crates.io and PyPI are the primary sources, so the app keeps working when search engines throttle the IP
- **Auto model detection** — reads LM Studio's `/api/v0/models` and uses whatever model is loaded; waits for one instead of loading models behind your back
- **No client-side limits** — no timeout, no `max_tokens`, no `temperature`: LM Studio decides
- **Grades degrade, never break** — the model's JSON is an enrichment layer: if it answers with one item, the real results still fill the grid

## How it works

1. Query goes to `/api/search` (90s cache per query+mode)
2. Server fetches GitHub + GitLab + npm + crates.io + PyPI; if fewer than 10 results it also tries DuckDuckGo Lite, Bing HTML and public SearXNG instances
   Every web row must share a word with the query, so a throttled engine returning somebody else SERP shows nothing instead of junk
3. Top 20 results go to the loaded LM Studio model (`/v1/chat/completions`, streamed by your machine, no timeout)
4. The JSON the model returns is merged with the raw results and rendered

## Tech stack

- **Frontend:** React 19 + Vite 7 + Tailwind 4 + lucide-react
- **Backend:** Node.js, http module only, zero runtime dependencies
- **AI:** LM Studio, OpenAI-compatible API on `http://127.0.0.1:1234`
- **Search:** GitHub REST, GitLab REST, npm registry, crates.io, PyPI (HTML), DuckDuckGo Lite → Bing HTML → SearXNG (best effort, relevance-gated)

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

## Shopping

Shopping reads the KaBuM! catalog API (their own storefront endpoint): real
titles, prices, list prices, discounts, stock, ratings and sellers. Rows that only
partially match the query are tagged **similar**, so an out-of-catalog product
shows close models instead of unrelated pages. Prices come straight from the store,
so this mode answers in under a second and never calls the model.

## Why a search can come back empty

DuckDuckGo and Bing answer a flagged IP with an empty or generic SERP, and public
SearXNG instances sit behind an antibot page. The registries are not affected, so
code/library queries always work; a shopping query can legitimately return nothing
and the UI says so instead of showing unrelated pages.

## Model notes

The model is auto-detected; nothing to configure. Small models (e.g. a 2B
quantized Gemma) usually answer with a single item — the UI then shows that one
ranked plus the remaining real results unranked. Bigger models rank and describe
more of the list.

## License

ISC
