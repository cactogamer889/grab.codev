import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle, ArrowUpRight, BookOpen, Check, ChevronDown, Clock, Code2, Cpu,
  ExternalLink, FileCode, Filter, GraduationCap, Globe, Info, Layers,
  Loader2, Package, RefreshCw, Search, Settings, ShieldCheck, ShoppingBag,
  ShoppingCart, Sparkles, Star, Store, Tag, Terminal, Trash2, Truck, Wrench, X, Zap
} from 'lucide-react';

const logoUrl = '/favicon.png';

const SOURCE_CATEGORIES = [
  { value: 'library', label: 'Library', icon: Layers },
  { value: 'framework', label: 'Framework', icon: Zap },
  { value: 'tool', label: 'Tool', icon: Wrench },
  { value: 'ide', label: 'IDE', icon: FileCode },
  { value: 'docs', label: 'Docs', icon: BookOpen },
  { value: 'tutorial', label: 'Tutorial', icon: GraduationCap },
  { value: 'api', label: 'API', icon: Globe },
  { value: 'database', label: 'Database', icon: Package },
  { value: 'devops', label: 'DevOps', icon: Wrench },
  { value: 'security', label: 'Security', icon: ShieldCheck },
  { value: 'ai', label: 'AI/ML', icon: Sparkles }
];

const STORES = [
  'Amazon', 'Mercado Livre', 'Magalu', 'Shopee', 'AliExpress', 'eBay', 'Kabum',
  'Pichau', 'Terabyte', 'Steam', 'Americanas', 'Casas Bahia', 'OLX', 'Walmart'
];

const SUGGESTIONS = {
  sources: ['react ui library', 'postgres vector search', 'rust web framework', 'local llm runtime', 'tailwind component kit'],
  shopping: ['rtx 4060 ti', 'ssd nvme 1tb', 'monitor 1440p 165hz', 'teclado mecânico 75%', 'placa mãe b650']
};

const SYSTEM_PROMPT = `You convert REAL web search results into structured JSON for a search UI.

HARD RULES
- Use ONLY the results provided. The URLs must be copied exactly, character for character.
- Never invent a URL, price, rating, review count or star count.
- If a value is unknown, use null. Never guess "reasonably".
- Output a single JSON array, no markdown fence, no prose before or after.
- Copy description facts from the supplied Summary instead of rewriting them in your own words, and only use tags that appear in the Summary or the query.

Item shape (sources mode):
{"title":"real title","url":"exact url from input","description":"1-2 factual sentences from the snippet","category":"library|framework|tool|ide|docs|tutorial|api|database|devops|security|ai","tags":["short","tags"],"rating":1-5,"free":true|false|null,"openSource":true|false|null,"license":"MIT"|null,"stars":number|null,"language":"JavaScript"|null,"pros":["..."],"cons":["..."],"bestFor":"who benefits"}

Item shape (shopping mode):
{"title":"real product name","url":"exact url from input","description":"factual summary of the snippet","store":"Amzn|Mercado Livre|..."|null,"price":"R$ 0,00"|null,"originalPrice":null|string,"discount":null|string,"rating":1-5,"free_shipping":true|false|null,"availability":"in_stock|low_stock|pre_order|unknown","condition":"new|used|refurbished|null","specs":["..."],"bestFor":"who this is for"}

Rank by usefulness for the query. Return 6-10 items. JSON array only.`;

function hostOf(url) {
  try { return new URL(url).hostname.replace(/^www\./, ''); } catch { return url; }
}

// Only used for real results the model did not get to — never for invented data.
function guessCategory(url) {
  const host = hostOf(url);
  if (/github|gitlab/.test(host)) return 'library';
  if (/^docs?\./.test(host) || /\/docs?(\/|$)/.test(url)) return 'docs';
  return 'tool';
}

function storeFromHost(url) {
  const host = hostOf(url).toLowerCase();
  const map = [
    ['amazon', 'Amazon'], ['mercadolivre', 'Mercado Livre'], ['mercadolibre', 'Mercado Livre'],
    ['magazineluiza', 'Magalu'], ['americanas', 'Americanas'], ['casasbahia', 'Casas Bahia'],
    ['shopee', 'Shopee'], ['aliexpress', 'AliExpress'], ['ebay', 'eBay'], ['kabum', 'KaBuM!'],
    ['pichau', 'Pichau'], ['terabyteshop', 'Terabyte'], ['submarino', 'Submarino'],
    ['olx.com', 'OLX'], ['bestbuy', 'Best Buy'], ['newegg', 'Newegg'], ['steampowered', 'Steam'],
    ['epicgames', 'Epic Games'], ['play.google', 'Google Play'], ['apps.apple', 'App Store'],
    ['microsoft', 'Microsoft Store']
  ];
  const hit = map.find(([frag]) => host.includes(frag));
  return hit ? hit[1] : null;
}

// The model can wrap JSON in fences, add prose, or leave a trailing comma.
// Recover instead of failing the whole search.
function salvageObjects(text) {
  const out = [];
  let depth = 0, start = -1, inString = false, escape = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inString) {
      if (escape) escape = false;
      else if (ch === '\\') escape = true;
      else if (ch === '"') inString = false;
      continue;
    }
    if (ch === '"') { inString = true; continue; }
    if (ch === '{') { if (depth === 0) start = i; depth++; }
    else if (ch === '}') {
      depth--;
      if (depth === 0 && start >= 0) {
        try { out.push(JSON.parse(text.slice(start, i + 1))); } catch { /* skip */ }
        start = -1;
      }
      if (depth < 0) depth = 0;
    }
  }
  return out;
}

function parseAiJson(raw) {
  if (!raw || !raw.trim()) return [];
  const cleaned = raw.replace(/```[a-zA-Z]*\n?/g, '').replace(/```/g, '').trim();
  const first = cleaned.indexOf('[');
  const last = cleaned.lastIndexOf(']');
  const candidates = [];
  if (first >= 0 && last > first) candidates.push(cleaned.slice(first, last + 1));
  candidates.push(cleaned);
  for (const candidate of candidates) {
    for (const attempt of [candidate, candidate.replace(/,\s*([\]}])/g, '$1')]) {
      try {
        const parsed = JSON.parse(attempt);
        if (Array.isArray(parsed)) return parsed;
        if (Array.isArray(parsed?.results)) return parsed.results;
        if (Array.isArray(parsed?.items)) return parsed.items;
      } catch { /* next attempt */ }
    }
  }
  return salvageObjects(cleaned);
}

const str = (v) => (typeof v === 'string' && v.trim() ? v.trim() : null);
const arr = (v) => (Array.isArray(v) ? v.filter((x) => typeof x === 'string' && x.trim()).slice(0, 8) : []);
const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);

function normalizeResult(raw, index, mode, webIndex) {
  const url = str(raw.url);
  const fallback = url && /^https?:\/\//.test(url) ? webIndex.get(hostOf(url)) : null;
  const finalUrl = url && /^https?:\/\//.test(url) ? url : fallback?.url || null;
  if (!finalUrl) return null;
  const title = str(raw.title) || fallback?.title || hostOf(finalUrl);
  const rating = num(raw.rating);
  return {
    id: `${finalUrl}#${index}`,
    url: finalUrl,
    title,
    description: str(raw.description) || str(fallback?.snippet) || '',
    category: str(raw.category) || (mode === 'shopping' ? 'store' : 'tool'),
    store: str(raw.store) || storeFromHost(finalUrl),
    tags: arr(raw.tags),
    rating: rating ? Math.max(1, Math.min(5, Math.round(rating))) : null,
    price: str(raw.price),
    originalPrice: str(raw.originalPrice),
    discount: str(raw.discount),
    free: typeof raw.free === 'boolean' ? raw.free : null,
    openSource: typeof raw.openSource === 'boolean' ? raw.openSource : null,
    license: str(raw.license),
    stars: num(raw.stars) ?? fallback?.stars ?? null,
    language: str(raw.language) || fallback?.language || null,
    freeShipping: typeof raw.free_shipping === 'boolean' ? raw.free_shipping : null,
    availability: str(raw.availability),
    condition: str(raw.condition),
    specs: arr(raw.specs),
    pros: arr(raw.pros),
    cons: arr(raw.cons),
    bestFor: str(raw.bestFor),
    host: hostOf(finalUrl)
  };
}

function priceValue(text) {
  if (!text) return null;
  const digits = text.replace(/[^\d,.]/g, '');
  const normalized = digits.replace(/\./g, '').replace(',', '.');
  const value = parseFloat(normalized);
  return Number.isFinite(value) ? value : null;
}

/* -------------------------------------------------------------- atoms --- */

function Dot({ tone = 'idle' }) {
  const color = tone === 'ok' ? 'bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.9)]'
    : tone === 'warn' ? 'bg-amber-400 shadow-[0_0_8px_rgba(251,191,36,0.8)]'
    : tone === 'bad' ? 'bg-rose-400' : 'bg-zinc-500';
  return <span className={`inline-block h-1.5 w-1.5 rounded-full ${color}`} />;
}

function Chip({ children, tone = 'muted', icon: Icon }) {
  const tones = {
    muted: 'bg-white/[0.04] text-zinc-400 border-white/[0.06]',
    green: 'bg-emerald-500/10 text-emerald-300 border-emerald-500/20',
    violet: 'bg-violet-500/10 text-violet-300 border-violet-500/20',
    amber: 'bg-amber-500/10 text-amber-300 border-amber-500/20',
    red: 'bg-rose-500/10 text-rose-300 border-rose-500/20',
    blue: 'bg-sky-500/10 text-sky-300 border-sky-500/20'
  };
  return (
    <span className={`inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10px] font-semibold tracking-wide ${tones[tone] || tones.muted}`}>
      {Icon ? <Icon className="h-2.5 w-2.5" /> : null}
      {children}
    </span>
  );
}

function Stars({ value }) {
  if (!value) return null;
  return (
    <span className="inline-flex items-center gap-0.5" title={`${value}/5`}>
      {Array.from({ length: 5 }, (_, i) => (
        <Star key={i} className={`h-3 w-3 ${i < value ? 'fill-amber-400 text-amber-400' : 'text-zinc-700'}`} />
      ))}
    </span>
  );
}

function SkeletonCard() {
  return (
    <div className="rounded-2xl border border-white/[0.05] bg-white/[0.015] p-5">
      <div className="flex gap-3">
        <div className="h-9 w-9 shrink-0 animate-pulse rounded-xl bg-white/[0.06]" />
        <div className="flex-1 space-y-2.5">
          <div className="h-3.5 w-2/5 animate-pulse rounded bg-white/[0.07]" />
          <div className="h-2.5 w-4/5 animate-pulse rounded bg-white/[0.04]" />
          <div className="h-2.5 w-3/5 animate-pulse rounded bg-white/[0.04]" />
          <div className="flex gap-2 pt-1">
            <div className="h-4 w-14 animate-pulse rounded bg-white/[0.05]" />
            <div className="h-4 w-10 animate-pulse rounded bg-white/[0.05]" />
            <div className="h-4 w-20 animate-pulse rounded bg-white/[0.05]" />
          </div>
        </div>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------- app --- */

export default function App() {
  const [query, setQuery] = useState('');
  const [mode, setMode] = useState('sources');
  const [results, setResults] = useState([]);
  const [phase, setPhase] = useState('idle'); // idle | searching | analyzing | done
  const [error, setError] = useState(null);
  const [expanded, setExpanded] = useState(null);
  const [showFilters, setShowFilters] = useState(false);
  const [showInfo, setShowInfo] = useState(false);
  const [showLogs, setShowLogs] = useState(false);
  const [logs, setLogs] = useState([]);
  const [lm, setLm] = useState({ online: null, model: null, loadedModel: null, models: [] });
  const [elapsed, setElapsed] = useState(0);
  const [filters, setFilters] = useState({ category: '', store: '', freeOnly: false, freeShipping: false, maxPrice: '', minRating: 0 });

  const logsEnd = useRef(null);
  const abortRef = useRef(null);
  const busy = phase === 'searching' || phase === 'analyzing';

  const log = (type, message) => {
    setLogs((prev) => [...prev.slice(-80), {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      type,
      message,
      time: new Date().toLocaleTimeString('pt-BR')
    }]);
  };

  /* ----- LM Studio: auto-detect, poll until a model is loaded ----- */
  const refreshModels = async () => {
    try {
      const res = await fetch('/api/models');
      const data = await res.json();
      setLm(data);
      return data;
    } catch {
      setLm({ online: false, model: null, loadedModel: null, models: [] });
      return null;
    }
  };

  useEffect(() => {
    refreshModels();
    const id = setInterval(refreshModels, 5000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    if (logsEnd.current) logsEnd.current.scrollIntoView({ block: 'nearest' });
  }, [logs, showLogs]);

  useEffect(() => {
    if (!busy) return undefined;
    const started = Date.now();
    setElapsed(0);
    const id = setInterval(() => setElapsed(Math.round((Date.now() - started) / 1000)), 1000);
    return () => clearInterval(id);
  }, [busy]);

  useEffect(() => {
    setFilters({ category: '', store: '', freeOnly: false, freeShipping: false, maxPrice: '', minRating: 0 });
    setResults([]);
    setError(null);
    setPhase('idle');
    if (abortRef.current) abortRef.current.abort();
  }, [mode]);

  const model = lm.loadedModel || lm.model;

  /* ------------------------------- search ------------------------------- */
  const runSearch = async (rawQuery) => {
    const q = (rawQuery ?? query).trim();
    if (!q || busy) return;
    setQuery(q);
    setError(null);
    setResults([]);
    setExpanded(null);

    const detected = await refreshModels();
    const activeModel = detected?.loadedModel || detected?.model;
    if (!detected?.online) {
      setPhase('idle');
      setError('LM Studio is not running. Start it (it should listen on port 1234) and this page will reconnect by itself.');
      log('error', 'LM Studio offline on 127.0.0.1:1234');
      return;
    }
    if (!activeModel) {
      setPhase('idle');
      setError('No model loaded in LM Studio. Load one — this page picks it up automatically within a few seconds.');
      log('error', 'No model loaded; waiting for LM Studio');
      return;
    }

    const controller = new AbortController();
    abortRef.current = controller;
    log('search', `[${mode}] "${q}"`);

    try {
      /* 1. real web results */
      setPhase('searching');
      log('search', mode === 'shopping' ? 'KaBuM! catalog…' : 'GitHub + GitLab + registries + web…');
      const webRes = await fetch(`/api/search?q=${encodeURIComponent(q)}&mode=${mode}`, { signal: controller.signal });
      const webData = await webRes.json();
      const web = webData.results || [];
      const webIndex = new Map(web.map((r) => [(r.url || '').replace(/[/?#].*$/, ''), r]));
      log('search', `${web.length} results${webData.cached ? ' (cache)' : ''}`);

      if (mode === 'shopping' && web.some((r) => r.price)) {
        const items = web
          .map((r, i) => normalizeResult({ ...r, description: r.snippet, category: r.category || 'store' }, i, mode, webIndex))
          .filter(Boolean);
        setResults(items.slice(0, 24));
        setPhase('done');
        log('result', items.length + ' store listings' + (webData.cached ? ' (cache)' : '') + ' — no model needed for prices');
        return;
      }

      if (!web.length) {
        setPhase('done');
        setError('The web search returned nothing. Try other keywords — it also depends on DuckDuckGo being reachable from here.');
        return;
      }

      /* 2. the model structures them — LM Studio keeps its own defaults */
      setPhase('analyzing');
      log('ai', `structuring with ${activeModel}`);
      const context = web.slice(0, 20).map((r, i) => [
        `[${i + 1}] ${r.title}`,
        `URL: ${r.url}`,
        r.snippet ? `Summary: ${r.snippet}` : null,
        r.stars ? `Stars: ${r.stars}` : null,
        r.language ? `Language: ${r.language}` : null,
        r.license ? `License: ${r.license}` : null,
        `Source: ${r.source}`
      ].filter(Boolean).join('\n')).join('\n\n');

      const hints = [];
      if (mode === 'sources') {
        if (filters.category) hints.push(`Prefer ${filters.category} tools.`);
        if (filters.freeOnly) hints.push('Only free / open-source items.');
      } else {
        if (filters.store) hints.push(`Prefer results from ${filters.store}.`);
        if (filters.maxPrice) hints.push(`Prefer items priced under R$ ${filters.maxPrice}.`);
        if (filters.freeShipping) hints.push('Prefer items with free shipping.');
      }

      const userPrompt = `Query: "${q}"\nMode: ${mode}\n${hints.join(' ')}\n\nREAL web results:\n\n${context}\n\nReturn the JSON array now.`;

      const res = await fetch('/v1/chat/completions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: activeModel,
          messages: [
            { role: 'system', content: SYSTEM_PROMPT },
            { role: 'user', content: userPrompt }
          ]
        }),
        signal: controller.signal
      });

      if (!res.ok) {
        const detail = await res.text().catch(() => '');
        throw new Error(`LM Studio respondeu ${res.status}${detail ? ` — ${detail.slice(0, 160)}` : ''}`);
      }

      const data = await res.json();
      const choice = data.choices?.[0]?.message || {};
      // some models put everything in reasoning_content and leave content empty
      const raw = choice.content || choice.reasoning_content || '';
      const usage = data.usage?.total_tokens;
      log('ai', `answered${usage ? ` (${usage} tokens)` : ''}`);

      const parsed = parseAiJson(raw);
      const seen = new Set();
      const fromAi = parsed
        .map((item, i) => normalizeResult(item, i, mode, webIndex))
        .filter(Boolean)
        .filter((item) => (seen.has(item.url) ? false : seen.add(item.url)));

      // The model ranks and enriches; it does not gate. Small models answer with
      // one or two items, so the untouched real results fill the rest of the grid.
      const fromWeb = web
        .filter((r) => !seen.has(r.url))
        .map((r, i) => normalizeResult(
          {
            ...r,
            title: r.title, url: r.url, description: r.snippet,
            category: r.category || (mode === 'shopping' ? 'store' : guessCategory(r.url)),
            stars: r.stars, language: r.language, source: r.source,
          },
          i, mode, webIndex
        ))
        .filter(Boolean)
        .filter((item) => (seen.has(item.url) ? false : seen.add(item.url)));

      const merged = [...fromAi, ...fromWeb].slice(0, 12);
      setResults(merged);
      setPhase('done');
      if (!fromAi.length) {
        // the model is an enrichment layer: unusable JSON is not an error the user must see
        log('warn', `${merged.length} raw results shown — model output was not usable`);
        setError(merged.length ? null : mode === 'shopping'
          ? 'KaBuM! has no listing for that — try a broader product name.'
          : 'No source answered this query right now. Try again in a few minutes.');
      } else {
        log('result', `${fromAi.length} ranked by the model, ${merged.length - fromAi.length} raw, ${merged.length} shown`);
      }
    } catch (err) {
      setPhase('idle');
      if (err.name === 'AbortError') {
        log('error', 'cancelled');
        return;
      }
      setError(err.message || 'Unexpected failure.');
      log('error', err.message || 'unknown error');
    } finally {
      abortRef.current = null;
    }
  };

  const cancel = () => {
    if (abortRef.current) abortRef.current.abort();
    setPhase('idle');
  };

  /* ------------------------------ derived ------------------------------ */
  const filtered = useMemo(() => results.filter((r) => {
    if (mode === 'sources') {
      if (filters.category && r.category !== filters.category) return false;
      if (filters.freeOnly && r.free === false) return false;
    } else {
      if (filters.store && r.store !== filters.store) return false;
      if (filters.freeShipping && r.freeShipping !== true) return false;
      if (filters.maxPrice) {
        const price = priceValue(r.price);
        if (price !== null && price > Number(filters.maxPrice)) return false;
      }
    }
    if (filters.minRating && (r.rating || 0) < filters.minRating) return false;
    return true;
  }), [results, filters, mode]);

  const activeFilters = [
    filters.category, filters.store, filters.freeOnly && 'free',
    filters.freeShipping && 'freeship', filters.maxPrice && 'max', filters.minRating && 'rating'
  ].filter(Boolean).length;
  const statusTone = lm.online === null ? 'idle' : !lm.online ? 'bad' : lm.loadedModel ? 'ok' : 'warn';
  const statusText = lm.online === null ? 'checking…' : !lm.online ? 'LM Studio offline' : lm.loadedModel ? lm.loadedModel : 'no model loaded';

  /* -------------------------------- UI -------------------------------- */
  return (
    <div className="relative flex min-h-screen flex-col bg-[#07070b] text-zinc-200">
      {/* ambience */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden">
        <div className="absolute -top-40 left-1/2 h-[520px] w-[820px] -translate-x-1/2 rounded-full bg-emerald-500/[0.07] blur-[140px]" />
        <div className={`absolute -bottom-52 ${mode === 'shopping' ? 'right-0 bg-violet-500/[0.08]' : 'left-0 bg-sky-500/[0.05]'} h-[480px] w-[700px] rounded-full blur-[150px] transition-colors duration-700`} />
        <div className="absolute inset-0 opacity-[0.35] [background-image:linear-gradient(to_right,rgba(255,255,255,0.035)_1px,transparent_1px),linear-gradient(to_bottom,rgba(255,255,255,0.035)_1px,transparent_1px)] [background-size:64px_64px] [mask-image:radial-gradient(ellipse_at_center,black,transparent_75%)]" />
      </div>

      {/* header */}
      <header className="sticky top-0 z-40 border-b border-white/[0.06] bg-[#07070b]/85 backdrop-blur-xl">
        <div className="mx-auto w-full max-w-6xl px-4">
          <div className="flex items-center gap-3 py-3">
            <button type="button" onClick={() => { setPhase('idle'); setResults([]); setError(null); setQuery(''); }} className="flex shrink-0 items-center gap-2.5" title="Reset">
              <span className="grid h-9 w-9 place-items-center overflow-hidden rounded-xl bg-gradient-to-br from-emerald-500 to-violet-600 shadow-lg shadow-emerald-900/30">
                <img src={logoUrl} alt="" className="h-full w-full object-contain" />
              </span>
              <span className="hidden text-[15px] font-black tracking-tight text-white sm:block">
                grab<span className="text-emerald-400">code</span>v
              </span>
            </button>

            <form onSubmit={(e) => { e.preventDefault(); runSearch(); }} className="relative mx-auto w-full max-w-2xl">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={mode === 'sources' ? 'Search libraries, tools, frameworks…' : 'Search products and prices…'}
                className={`w-full rounded-xl border border-white/[0.08] bg-white/[0.03] py-2.5 pl-10 pr-24 text-sm text-white placeholder:text-zinc-500 outline-none transition focus:bg-white/[0.05] ${
                  mode === 'shopping'
                    ? 'focus:border-violet-500/40 focus:ring-4 focus:ring-violet-500/10'
                    : 'focus:border-emerald-500/40 focus:ring-4 focus:ring-emerald-500/10'
                }`}
              />
              <div className="absolute right-1.5 top-1/2 flex -translate-y-1/2 items-center gap-1">
                <button type="button"
                  type="button"
                  onClick={() => setShowFilters((v) => !v)}
                  className={`relative grid h-8 w-8 place-items-center rounded-lg transition ${showFilters || activeFilters ? 'bg-emerald-500/15 text-emerald-300' : 'text-zinc-500 hover:bg-white/5 hover:text-zinc-300'}`}
                  title="Filters"
                >
                  <Filter className="h-3.5 w-3.5" />
                  {activeFilters > 0 && <span className="absolute right-1 top-1 h-1.5 w-1.5 rounded-full bg-emerald-400" />}
                </button>
                {busy ? (
                  <button type="button" type="button" onClick={cancel} className="grid h-8 w-8 place-items-center rounded-lg bg-rose-500/15 text-rose-300 transition hover:bg-rose-500/25" title="Cancel">
                    <X className="h-3.5 w-3.5" />
                  </button>
                ) : (
                  <button type="submit" disabled={!query.trim()} className="grid h-8 w-8 place-items-center rounded-lg bg-emerald-500 text-zinc-950 transition hover:bg-emerald-400 disabled:cursor-not-allowed disabled:bg-white/10 disabled:text-zinc-500" title="Search">
                    <ArrowUpRight className="h-4 w-4" />
                  </button>
                )}
              </div>
            </form>

            <div className="flex shrink-0 items-center gap-2">
              <div className="hidden items-center gap-2 rounded-lg border border-white/[0.06] bg-white/[0.02] px-2.5 py-1.5 md:flex" title="LM Studio status">
                <Dot tone={statusTone} />
                <span className="max-w-[150px] truncate text-[11px] font-semibold text-zinc-400">{statusText}</span>
              </div>
              <button type="button" onClick={() => setShowInfo(true)} className="grid h-8 w-8 place-items-center rounded-lg text-zinc-500 transition hover:bg-white/5 hover:text-zinc-200" title="About">
                <Settings className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div className="flex items-center gap-3 pb-3">
            <div className="flex rounded-lg border border-white/[0.06] bg-white/[0.02] p-0.5">
              {[
                { id: 'sources', label: 'Sources', icon: Code2, tone: 'emerald' },
                { id: 'shopping', label: 'Shopping', icon: ShoppingCart, tone: 'violet' }
              ].map(({ id, label, icon: Icon, tone }) => (
                <button type="button"
                  key={id}
                  onClick={() => setMode(id)}
                  className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider transition ${
                    mode === id
                      ? tone === 'violet' ? 'bg-violet-500/15 text-violet-300' : 'bg-emerald-500/15 text-emerald-300'
                      : 'text-zinc-500 hover:text-zinc-300'
                  }`}
                >
                  <Icon className="h-3 w-3" /> {label}
                </button>
              ))}
            </div>
            <span className="text-[10px] font-semibold text-zinc-600">
              {mode === 'sources' ? 'GitHub · GitLab · npm · crates · PyPI · web' : 'KaBuM! listings · real prices and stock'} · structured by your local model
            </span>
            <div className="ml-auto flex items-center gap-2 md:hidden">
              <Dot tone={statusTone} />
              <span className="max-w-[110px] truncate text-[10px] font-semibold text-zinc-500">{statusText}</span>
            </div>
          </div>

          {showFilters && (
            <div className="mb-3 rounded-xl border border-white/[0.06] bg-white/[0.02] p-3">
              <div className="flex flex-wrap items-center gap-2">
                {mode === 'sources'
                  ? SOURCE_CATEGORIES.map(({ value, label, icon: Icon }) => (
                    <button type="button"
                      key={value}
                      onClick={() => setFilters((f) => ({ ...f, category: f.category === value ? '' : value }))}
                      className={`flex items-center gap-1 rounded-md border px-2 py-1 text-[10px] font-semibold transition ${
                        filters.category === value
                          ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                          : 'border-white/[0.06] bg-white/[0.02] text-zinc-500 hover:border-white/15 hover:text-zinc-300'
                      }`}
                    >
                      <Icon className="h-2.5 w-2.5" /> {label}
                    </button>
                  ))
                  : STORES.map((store) => (
                    <button type="button"
                      key={store}
                      onClick={() => setFilters((f) => ({ ...f, store: f.store === store ? '' : store }))}
                      className={`flex items-center gap-1 rounded-md border px-2 py-1 text-[10px] font-semibold transition ${
                        filters.store === store
                          ? 'border-violet-500/30 bg-violet-500/10 text-violet-300'
                          : 'border-white/[0.06] bg-white/[0.02] text-zinc-500 hover:border-white/15 hover:text-zinc-300'
                      }`}
                    >
                      <Store className="h-2.5 w-2.5" /> {store}
                    </button>
                  ))}
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-3 border-t border-white/[0.05] pt-2">
                {mode === 'sources' ? (
                  <label className="flex cursor-pointer items-center gap-1.5 text-[10px] font-semibold text-zinc-400">
                    <input
                      type="checkbox"
                      checked={filters.freeOnly}
                      onChange={(e) => setFilters((f) => ({ ...f, freeOnly: e.target.checked }))}
                      className="h-3 w-3 accent-emerald-500"
                    />
                    Free / open source only
                  </label>
                ) : (
                  <>
                    <label className="flex cursor-pointer items-center gap-1.5 text-[10px] font-semibold text-zinc-400">
                      <input
                        type="checkbox"
                        checked={filters.freeShipping}
                        onChange={(e) => setFilters((f) => ({ ...f, freeShipping: e.target.checked }))}
                        className="h-3 w-3 accent-violet-500"
                      />
                      Free shipping
                    </label>
                    <div className="flex items-center gap-1.5">
                      <span className="text-[10px] font-semibold text-zinc-500">Max R$</span>
                      <input
                        type="number"
                        value={filters.maxPrice}
                        onChange={(e) => setFilters((f) => ({ ...f, maxPrice: e.target.value }))}
                        className="w-20 rounded-md border border-white/[0.08] bg-white/[0.03] px-2 py-1 text-[11px] text-white outline-none focus:border-violet-500/40"
                      />
                    </div>
                  </>
                )}
                <div className="flex items-center gap-1.5">
                  <span className="text-[10px] font-semibold text-zinc-500">Min ★</span>
                  <input
                    type="range" min="0" max="5"
                    value={filters.minRating}
                    onChange={(e) => setFilters((f) => ({ ...f, minRating: Number(e.target.value) }))}
                    className="w-24 accent-emerald-500"
                  />
                  <span className="w-3 text-[10px] font-bold text-zinc-400">{filters.minRating}</span>
                </div>
                {activeFilters > 0 && (
                  <button type="button"
                    onClick={() => setFilters({ category: '', store: '', freeOnly: false, freeShipping: false, maxPrice: '', minRating: 0 })}
                    className="ml-auto flex items-center gap-1 text-[10px] font-bold text-rose-400 hover:text-rose-300"
                  >
                    <X className="h-3 w-3" /> Clear
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      </header>

      <main className="relative mx-auto w-full max-w-6xl flex-1 px-4 py-6">
        {error && (
          <div className="mb-5 flex items-start gap-3 rounded-xl border border-rose-500/20 bg-rose-500/[0.07] p-3.5 text-rose-200">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <p className="flex-1 text-[13px] leading-relaxed">{error}</p>
            <button type="button" onClick={() => setError(null)} className="grid h-6 w-6 place-items-center rounded-md text-rose-300/70 hover:bg-rose-500/10 hover:text-rose-200">
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {/* idle / hero */}
        {phase === 'idle' && !results.length && (
          <section className="mx-auto max-w-3xl py-14 text-center sm:py-20">
            <div className="relative mx-auto mb-8 grid h-16 w-16 place-items-center">
              <div className={`absolute inset-0 rounded-2xl blur-2xl ${mode === 'shopping' ? 'bg-violet-500/30' : 'bg-emerald-500/25'}`} />
              <div className={`relative grid h-16 w-16 place-items-center rounded-2xl border bg-gradient-to-br ${
                mode === 'shopping' ? 'border-violet-500/25 from-violet-500/15 to-violet-900/10' : 'border-emerald-500/25 from-emerald-500/15 to-emerald-900/10'
              }`}>
                <img src={logoUrl} alt="" className="h-9 w-9 object-contain" />
              </div>
            </div>
            <h1 className="text-balance text-4xl font-black leading-[0.95] tracking-tight text-white sm:text-5xl">
              Find the{' '}
              <span className={mode === 'shopping' ? 'text-violet-400' : 'text-emerald-400'}>
                {mode === 'shopping' ? 'best deals' : 'best sources'}
              </span>
            </h1>
            <p className="mx-auto mt-4 max-w-lg text-sm leading-relaxed text-zinc-400">
              {mode === 'shopping'
                ? 'Live prices scraped from the web, then structured by the model already loaded in your LM Studio.'
                : 'Real search results from DuckDuckGo, GitHub and GitLab — structured into ratings, licenses and pros/cons by your local model.'}
            </p>

            <div className="mt-8 flex flex-wrap items-center justify-center gap-2">
              {SUGGESTIONS[mode].map((s) => (
                <button type="button"
                  key={s}
                  onClick={() => runSearch(s)}
                  className="rounded-full border border-white/[0.07] bg-white/[0.03] px-3 py-1.5 text-[11px] font-semibold text-zinc-400 transition hover:border-emerald-500/30 hover:bg-emerald-500/[0.07] hover:text-emerald-200"
                >
                  {s}
                </button>
              ))}
            </div>

            <div className="mx-auto mt-14 grid max-w-2xl gap-3 sm:grid-cols-3">
              {[
                { icon: Globe, title: 'Real web, no mock', text: 'DuckDuckGo Lite + HTML, GitHub and GitLab APIs.' },
                { icon: Cpu, title: 'Your GPU, your rules', text: 'Generation settings stay inside LM Studio.' },
                { icon: ShieldCheck, title: 'Nothing leaves the box', text: 'Queries go straight to the model on localhost.' }
              ].map(({ icon: Icon, title, text }) => (
                <div key={title} className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-3.5 text-left">
                  <Icon className="mb-2 h-4 w-4 text-emerald-400/80" />
                  <p className="text-[11px] font-bold text-zinc-200">{title}</p>
                  <p className="mt-0.5 text-[10px] leading-relaxed text-zinc-500">{text}</p>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* busy */}
        {busy && (
          <section>
            <div className="mb-4 flex flex-wrap items-center gap-3 rounded-xl border border-white/[0.06] bg-white/[0.02] px-4 py-3">
              <Loader2 className="h-4 w-4 animate-spin text-emerald-400" />
              <div className="flex-1">
                <p className="text-[12px] font-bold text-zinc-200">
                  {phase === 'searching' ? 'Searching the web…' : `Structuring results with ${model || 'the local model'}`}
                </p>
                <p className="text-[10px] text-zinc-500">
                  {phase === 'searching'
                    ? 'DuckDuckGo, GitHub and GitLab in parallel.'
                    : 'LM Studio is generating. Big models can take a minute — there is no timeout cutting it off.'}
                </p>
              </div>
              <span className="flex items-center gap-1 rounded-md bg-white/[0.04] px-2 py-1 text-[10px] font-bold text-zinc-400">
                <Clock className="h-3 w-3" /> {elapsed}s
              </span>
            </div>
            <div className="grid gap-3">
              {[0, 1, 2, 3].map((i) => <SkeletonCard key={i} />)}
            </div>
          </section>
        )}

        {/* results */}
        {!busy && results.length > 0 && (
          <section>
            <div className="mb-3 flex flex-wrap items-center gap-3">
              <h2 className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.18em] text-zinc-500">
                <span className={`h-1.5 w-1.5 rounded-full ${mode === 'shopping' ? 'bg-violet-400' : 'bg-emerald-400'}`} />
                {filtered.length} of {results.length} results
              </h2>
              <span className="text-[10px] font-semibold text-zinc-600">for “{query}”</span>
              <button type="button" onClick={() => runSearch()} className="ml-auto flex items-center gap-1 rounded-md px-2 py-1 text-[10px] font-bold text-zinc-500 transition hover:bg-white/5 hover:text-zinc-200">
                <RefreshCw className="h-3 w-3" /> search again
              </button>
            </div>

            <div className="grid gap-3">
              {filtered.map((item) => {
                const isOpen = expanded === item.id;
                const Icon = mode === 'shopping' ? (item.store ? Store : ShoppingBag) : (fileIcon(item.category));
                return (
                  <article
                    key={item.id}
                    className={`group relative overflow-hidden rounded-2xl border border-white/[0.06] bg-white/[0.02] p-4 transition duration-200 hover:bg-white/[0.035] ${
                      mode === 'shopping' ? 'hover:border-violet-500/25' : 'hover:border-emerald-500/25'
                    }`}
                  >
                    <div className={`absolute inset-y-0 left-0 w-px bg-gradient-to-b ${mode === 'shopping' ? 'from-violet-400/0 via-violet-400/60 to-violet-400/0' : 'from-emerald-400/0 via-emerald-400/60 to-emerald-400/0'} opacity-0 transition group-hover:opacity-100`} />
                    <div className="flex gap-3.5">
                      <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl border ${
                        mode === 'shopping' ? 'border-violet-500/15 bg-violet-500/10 text-violet-300' : 'border-emerald-500/15 bg-emerald-500/10 text-emerald-300'
                      }`}>
                        <Icon className="h-4 w-4" />
                      </span>

                      <div className="min-w-0 flex-1">
                        <div className="flex items-start gap-2">
                          <a
                            href={item.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="min-w-0 flex-1 text-[15px] font-bold leading-snug text-white transition hover:text-emerald-300"
                          >
                            {item.title}
                          </a>
                          <a href={item.url} target="_blank" rel="noopener noreferrer" className="mt-0.5 shrink-0 text-zinc-600 transition hover:text-emerald-300">
                            <ExternalLink className="h-3.5 w-3.5" />
                          </a>
                        </div>

                        <p className="mt-0.5 flex items-center gap-1.5 text-[10px] font-semibold text-zinc-500">
                          <span className="truncate">{item.host}</span>
                          {item.language ? <><span className="text-zinc-700">/</span><span>{item.language}</span></> : null}
                          {item.stars ? <><span className="text-zinc-700">/</span><span className="flex items-center gap-0.5"><Star className="h-2.5 w-2.5 fill-amber-400 text-amber-400" />{item.stars}</span></> : null}
                        </p>

                        {item.description ? (
                          <p className={`mt-1.5 text-[12.5px] leading-relaxed text-zinc-400 ${isOpen ? '' : 'line-clamp-2'}`}>{item.description}</p>
                        ) : null}

                        {mode === 'shopping' && item.price ? (
                          <div className="mt-2 flex flex-wrap items-baseline gap-2">
                            <span className="text-lg font-black tracking-tight text-violet-300">{item.price}</span>
                            {item.originalPrice ? <span className="text-[11px] text-zinc-500 line-through">{item.originalPrice}</span> : null}
                            {item.discount ? <Chip tone="red">{item.discount}</Chip> : null}
                            {item.store ? <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-500">{item.store}</span> : null}
                          </div>
                        ) : null}

                        <div className="mt-2 flex flex-wrap items-center gap-1.5">
                          {item.rating ? <Stars value={item.rating} /> : null}
                          <Chip tone={mode === 'shopping' ? 'violet' : 'green'}>{item.category}</Chip>
                          {item.free === true ? <Chip tone="green">free</Chip> : null}
                          {item.free === false ? <Chip tone="amber">paid</Chip> : null}
                          {item.openSource === true ? <Chip tone="green" icon={Globe}>open source</Chip> : null}
                          {item.license ? <Chip>{item.license}</Chip> : null}
                          {item.freeShipping === true ? <Chip tone="blue" icon={Truck}>free ship</Chip> : null}
                          {item.condition ? <Chip>{item.condition}</Chip> : null}
                          {item.availability === 'in_stock' ? <Chip tone="green">in stock</Chip> : null}
                          {item.availability === 'low_stock' ? <Chip tone="amber">low stock</Chip> : null}
                          {item.tags.slice(0, 4).map((t) => <Chip key={t} icon={Tag}>{t}</Chip>)}
                        </div>

                        {item.specs.length > 0 && isOpen ? (
                          <ul className="mt-2 grid gap-1 sm:grid-cols-2">
                            {item.specs.map((s) => (
                              <li key={s} className="flex items-start gap-1.5 text-[11px] text-zinc-400">
                                <Check className="mt-0.5 h-3 w-3 shrink-0 text-emerald-400/70" /> {s}
                              </li>
                            ))}
                          </ul>
                        ) : null}

                        {isOpen && (item.pros.length > 0 || item.cons.length > 0 || item.bestFor) ? (
                          <div className="mt-3 grid gap-3 rounded-xl border border-white/[0.05] bg-black/20 p-3 sm:grid-cols-2">
                            {item.bestFor ? (
                              <p className="sm:col-span-2 flex items-start gap-1.5 text-[11px] text-zinc-400">
                                <Info className="mt-0.5 h-3 w-3 shrink-0 text-sky-400/80" /> {item.bestFor}
                              </p>
                            ) : null}
                            {item.pros.length > 0 ? (
                              <div>
                                <p className="mb-1 text-[9px] font-black uppercase tracking-wider text-emerald-400/80">Pros</p>
                                <ul className="space-y-0.5">
                                  {item.pros.map((p) => <li key={p} className="text-[11px] text-zinc-400">+ {p}</li>)}
                                </ul>
                              </div>
                            ) : null}
                            {item.cons.length > 0 ? (
                              <div>
                                <p className="mb-1 text-[9px] font-black uppercase tracking-wider text-rose-400/80">Cons</p>
                                <ul className="space-y-0.5">
                                  {item.cons.map((c) => <li key={c} className="text-[11px] text-zinc-400">− {c}</li>)}
                                </ul>
                              </div>
                            ) : null}
                          </div>
                        ) : null}

                        <div className="mt-2.5 flex items-center gap-2">
                          {(item.pros.length > 0 || item.cons.length > 0 || item.specs.length > 0 || item.bestFor) && (
                            <button type="button"
                              onClick={() => setExpanded(isOpen ? null : item.id)}
                              className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-zinc-500 transition hover:text-zinc-200"
                            >
                              {isOpen ? 'Less' : 'Details'}
                              <ChevronDown className={`h-3 w-3 transition-transform ${isOpen ? 'rotate-180' : ''}`} />
                            </button>
                          )}
                          <a
                            href={item.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className={`ml-auto flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider transition ${
                              mode === 'shopping'
                                ? 'border-violet-500/25 bg-violet-500/10 text-violet-300 hover:bg-violet-500 hover:text-white'
                                : 'border-emerald-500/25 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500 hover:text-zinc-950'
                            }`}
                          >
                            {mode === 'shopping' ? <ShoppingBag className="h-3 w-3" /> : <ArrowUpRight className="h-3 w-3" />}
                            {mode === 'shopping' ? 'Buy' : 'Open'}
                          </a>
                        </div>
                      </div>
                    </div>
                  </article>
                );
              })}

              {filtered.length === 0 && (
                <div className="rounded-2xl border border-white/[0.06] bg-white/[0.02] p-10 text-center">
                  <Filter className="mx-auto mb-3 h-6 w-6 text-zinc-600" />
                  <p className="text-sm font-bold text-zinc-300">Filters hide every result</p>
                  <p className="mt-1 text-xs text-zinc-500">Clear a filter to see the rest.</p>
                </div>
              )}
            </div>
          </section>
        )}

        {/* empty after search */}
        {!busy && !results.length && phase === 'done' && (
          <div className="py-24 text-center">
            <Search className="mx-auto mb-3 h-6 w-6 text-zinc-600" />
            <p className="text-sm font-bold text-zinc-300">Nothing came back</p>
            <p className="mt-1 text-xs text-zinc-500">Try different keywords.</p>
          </div>
        )}
      </main>

      {/* footer: logs + status */}
      <footer className="border-t border-white/[0.06] bg-black/30">
        <div className="mx-auto w-full max-w-6xl px-4">
          <button type="button"
            onClick={() => setShowLogs((v) => !v)}
            className="flex w-full items-center gap-2 py-2.5 text-[10px] font-bold uppercase tracking-[0.16em] text-zinc-500 transition hover:text-zinc-300"
          >
            <Terminal className="h-3.5 w-3.5" />
            Activity
            {logs.length > 0 && <span className="rounded bg-emerald-500/10 px-1.5 py-0.5 text-[9px] text-emerald-300">{logs.length}</span>}
            <ChevronDown className={`ml-auto h-3.5 w-3.5 transition-transform ${showLogs ? 'rotate-180' : ''}`} />
          </button>
          {showLogs && (
            <div className="max-h-44 space-y-0.5 overflow-y-auto pb-2">
              {logs.length === 0 ? (
                <p className="py-1 text-[10px] text-zinc-600">No activity yet.</p>
              ) : logs.map((l) => (
                <div key={l.id} className="flex items-start gap-2 py-0.5 text-[10px]">
                  <span className="shrink-0 font-mono text-zinc-600">{l.time}</span>
                  <span className={`shrink-0 rounded px-1 text-[9px] font-bold uppercase ${
                    l.type === 'error' ? 'bg-rose-500/10 text-rose-300'
                      : l.type === 'ai' ? 'bg-sky-500/10 text-sky-300'
                        : l.type === 'result' ? 'bg-violet-500/10 text-violet-300'
                          : 'bg-emerald-500/10 text-emerald-300'
                  }`}>{l.type}</span>
                  <span className="flex-1 text-zinc-400">{l.message}</span>
                </div>
              ))}
              <div ref={logsEnd} />
            </div>
          )}
        </div>
        <div className="border-t border-white/[0.06] py-2.5">
          <div className="mx-auto flex w-full max-w-6xl items-center gap-3 px-4">
            <span className="text-[9px] font-bold text-zinc-600">open-source v3.0.0 · Cactogamer889</span>
            <span className="ml-auto flex items-center gap-1.5 text-[9px] font-semibold text-zinc-600">
              <Dot tone={statusTone} /> {statusText}
            </span>
            {logs.length > 0 && (
              <button type="button" onClick={() => setLogs([])} className="flex items-center gap-1 text-[9px] font-bold text-zinc-600 hover:text-rose-300">
                <Trash2 className="h-2.5 w-2.5" /> clear
              </button>
            )}
          </div>
        </div>
      </footer>

      {/* info modal */}
      {showInfo && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm" onClick={() => setShowInfo(false)}>
          <div className="w-full max-w-md overflow-hidden rounded-2xl border border-white/10 bg-[#0d0d13] shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between border-b border-white/[0.06] p-4">
              <h2 className="flex items-center gap-2 text-sm font-black text-white"><Cpu className="h-4 w-4 text-emerald-400" /> Runtime</h2>
              <button type="button" onClick={() => setShowInfo(false)} className="grid h-7 w-7 place-items-center rounded-lg text-zinc-500 hover:bg-white/5 hover:text-white">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-3 p-4">
              <Row label="LM Studio" value={lm.online ? 'online · 127.0.0.1:1234' : 'offline'} tone={lm.online ? 'ok' : 'bad'} />
              <Row label="Loaded model" value={lm.loadedModel || 'none — load one in LM Studio'} tone={lm.loadedModel ? 'ok' : 'warn'} />
              <Row label="Generation" value="owned by LM Studio (no max_tokens / temperature / timeout here)" />
              <Row label="Web sources" value={mode === 'shopping' ? 'DuckDuckGo Lite + HTML' : 'DuckDuckGo Lite + HTML · GitHub · GitLab'} />
              <Row label="Search cache" value="90 s per query" />
              <div className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-3">
                <p className="mb-1.5 text-[9px] font-black uppercase tracking-widest text-zinc-500">Models seen</p>
                {lm.models.length === 0 ? (
                  <p className="text-[11px] text-zinc-500">None. Download one in LM Studio.</p>
                ) : (
                  <ul className="space-y-1">
                    {lm.models.map((m) => (
                      <li key={m.id} className="flex items-center gap-2 text-[11px]">
                        <Dot tone={m.state === 'loaded' ? 'ok' : 'idle'} />
                        <span className="flex-1 truncate text-zinc-300">{m.id}</span>
                        <span className="text-[9px] uppercase text-zinc-600">{m.quantization || m.type || ''}</span>
                      </li>
                    ))}
                  </ul>
                )}
                <button type="button" onClick={refreshModels} className="mt-2 flex items-center gap-1 text-[10px] font-bold text-emerald-400 hover:text-emerald-300">
                  <RefreshCw className="h-3 w-3" /> rescan
                </button>
              </div>
              <p className="text-[10px] leading-relaxed text-zinc-600">
                The page auto-detects the loaded model every 5 s and uses it. Load a model in LM Studio and search — no configuration needed.
              </p>
            </div>
            <div className="flex justify-end border-t border-white/[0.06] p-3">
              <button type="button" onClick={() => setShowInfo(false)} className="rounded-lg bg-emerald-500 px-3 py-1.5 text-[10px] font-bold text-zinc-950 hover:bg-emerald-400">Done</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function Row({ label, value, tone }) {
  return (
    <div className="flex items-center gap-2 rounded-lg border border-white/[0.05] bg-white/[0.02] px-3 py-2">
      <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-500">{label}</span>
      <span className="ml-auto flex items-center gap-1.5 text-right text-[11px] font-semibold text-zinc-300">
        {tone ? <Dot tone={tone} /> : null}
        {value}
      </span>
    </div>
  );
}

function fileIcon(category) {
  const map = {
    library: Layers, framework: Zap, tool: Wrench, ide: FileCode, docs: BookOpen,
    documentation: BookOpen, tutorial: GraduationCap, api: Globe, database: Package,
    devops: Wrench, security: ShieldCheck, ai: Sparkles, store: Store
  };
  return map[category] || Package;
}
