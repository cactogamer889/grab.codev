const http = require('http');
const https = require('https');
const fs = require('fs');
const path = require('path');

const PORT = 5173;
// LM Studio is configured here, not in the UI.
const LM_STUDIO = 'http://127.0.0.1:1234';
const DIST = path.join(__dirname, 'client', 'dist');

const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp',
  '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.woff': 'font/woff', '.woff2': 'font/woff2'
};

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

/* Full browser header set: a bare UA makes Bing answer with a generic SERP for our flagged IP. */
const BROWSER_HEADERS = {
  Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
  "Accept-Language": "pt-BR,pt;q=0.9,en-US;q=0.8,en;q=0.7",
  "Upgrade-Insecure-Requests": "1",
  "Sec-Fetch-Dest": "document",
  "Sec-Fetch-Mode": "navigate",
  "Sec-Fetch-Site": "none",
  "Sec-Fetch-User": "?1"
};

/* ---------------------------------------------------------------- http --- */

function request(target, opts = {}) {
  const { method = 'GET', headers = {}, body = null, timeout = 12000, redirects = 4 } = opts;
  return new Promise((resolve, reject) => {
    let targetUrl;
    try { targetUrl = new URL(target); } catch (e) { return reject(e); }
    const mod = targetUrl.protocol === 'https:' ? https : http;
    const req = mod.request(targetUrl, {
      method,
      headers: {
        'User-Agent': UA,
        'Accept-Language': 'pt-BR,pt;q=0.9,en;q=0.8',
        ...headers,
        ...(body ? { 'Content-Length': Buffer.byteLength(body) } : {})
      }
    }, (res) => {
      if ([301, 302, 303, 307, 308].includes(res.statusCode) && res.headers.location && redirects > 0) {
        res.resume();
        const next = new URL(res.headers.location, targetUrl).toString();
        return request(next, { ...opts, redirects: redirects - 1 }).then(resolve, reject);
      }
      let data = '';
      res.setEncoding('utf8');
      res.on('data', (chunk) => { data += chunk; });
      res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, text: data }));
    });
    // search fetches fail fast; the LM Studio proxy below is the one that must never time out
    req.setTimeout(timeout, () => req.destroy(new Error('timeout')));
    req.on('error', reject);
    if (body) req.write(body);
    req.end();
  });
}

const decode = (s = '') => s
  .replace(/<!\[CDATA\[(.*?)\]\]>/gs, '$1')
  .replace(/<[^>]+>/g, '')
  .replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#x27;|&#39;|&apos;/g, "'")
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&nbsp;/g, ' ')
  .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
  .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
  .replace(/\s+/g, ' ')
  .trim();

function unwrapUrl(href = '') {
  if (!href) return '';
  let url = href.replace(/&amp;/g, '&');
  if (url.startsWith('//')) url = 'https:' + url;
  const redirect = url.match(/[?&](?:uddg|u)=([^&]+)/);
  if (/duckduckgo\.com\/(l|html|y\.js)/.test(url) && redirect) {
    try { url = decodeURIComponent(redirect[1]); } catch { /* keep raw */ }
  }
  return url.startsWith('http') ? url : '';
}

const SKIP_HOST = /(^|\.)(duckduckgo\.com|duckduckgo\.co|doubleclick\.net|googleadservices\.com|bing\.com\/aclick)$/i;

function isRealResult(url) {
  if (!url) return false;
  try {
    const host = new URL(url).hostname;
    return !SKIP_HOST.test(host);
  } catch { return false; }
}

/* ------------------------------------------------------- duckduckgo --- */

// lite.duckduckgo.com uses class='result-link'; html.duckduckgo.com uses class="result__a".
function parseDdg(html) {
  const out = [];
  const linkRe = /<a[^>]+href="([^"]+)"[^>]*class=['"](?:result-link|result__a)['"][^>]*>([\s\S]*?)<\/a>/gi;
  const snippetRe = /class=['"](?:result-snippet|result__snippet)['"][^>]*>([\s\S]*?)<\/(?:td|a|div|span)>/gi;
  const snippets = [];
  let m;
  while ((m = snippetRe.exec(html)) !== null) snippets.push(decode(m[1]));
  let i = 0;
  while ((m = linkRe.exec(html)) !== null) {
    const url = unwrapUrl(m[1]);
    const title = decode(m[2]);
    if (!title || !isRealResult(url)) continue;
    out.push({ url, title, snippet: snippets[i] || '', source: 'web' });
    i++;
  }
  return out;
}

async function ddgLite(query) {
  const body = `q=${encodeURIComponent(query)}&kl=wt-wt`;
  const res = await request('https://lite.duckduckgo.com/lite/', {
    method: 'POST',
    body,
    timeout: 4000,
    headers: { 'Content-Type': 'application/x-www-form-urlencoded', Referer: 'https://lite.duckduckgo.com/' }
  });
  if (res.status === 202 || /anomaly-modal|captcha/i.test(res.text)) return null;
  return parseDdg(res.text);
}

async function ddgHtml(query) {
  const res = await request(`https://html.duckduckgo.com/html/?q=${encodeURIComponent(query)}&kl=wt-wt`, { timeout: 4000 });
  if (res.status === 202 || /anomaly-modal|captcha/i.test(res.text)) return null;
  return parseDdg(res.text);
}

// DDG starts answering with empty/anomaly pages when hit in bursts, so every
// request goes through one serial slot with a small gap, and a miss is retried.
const DDG_GAP = 400;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let ddgSlot = Promise.resolve();

function ddgGate(fn) {
  const run = ddgSlot.then(fn).finally(() => sleep(DDG_GAP));
  ddgSlot = run.catch(() => {});
  return run;
}

let ddgBlockedUntil = 0;

async function ddg(query) {
  if (Date.now() < ddgBlockedUntil) return [];
  const attempts = [[ddgLite, 0], [ddgLite, 1400], [ddgHtml, 400]];
  for (const [fn, wait] of attempts) {
    const rows = await ddgGate(() => fn(query)).catch(() => null);
    if (rows === null) {
      // a throttle page, not an empty result: retrying this attempt is pointless
      ddgBlockedUntil = Date.now() + 5 * 60 * 1000;
      return [];
    }
    if (rows.length) return rows;
    if (wait) await sleep(wait);
  }
  // DDG is throttling this IP: stop paying its retries for the next 5 minutes
  ddgBlockedUntil = Date.now() + 5 * 60 * 1000;
  return [];
}

// DuckDuckGo throttles scrapers from an IP after a burst, so Bing (same
// keyless HTML scrape) steps in when DDG answers with its anomaly page.
function unwrapBing(href) {
  try {
    const u = new URL(href).searchParams.get('u');
    if (u && u.startsWith('a1')) {
      return Buffer.from(u.slice(2).replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8');
    }
  } catch { /* keep the raw href */ }
  return href;
}

function parseBing(html) {
  const chunks = html.split('class="b_algo"').slice(1);
  const out = [];
  for (const chunk of chunks.slice(0, 12)) {
    const link = chunk.match(/<h2[^>]*>\s*<a[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/i);
    if (!link) continue;
    const url = unwrapBing(decode(link[1]));
    if (!/^https?:\/\//.test(url) || isRealResult(url) === false) continue;
    const para = chunk.match(/<p[^>]*>([\s\S]*?)<\/p>/i);
    out.push({
      url,
      title: decode(link[2].replace(/<[^>]*>/g, '')).trim() || url,
      snippet: para ? decode(para[1].replace(/<[^>]*>/g, '')).trim().slice(0, 300) : '',
      source: 'web'
    });
  }
  return out;
}

async function bing(query) {
  const res = await request(`https://www.bing.com/search?q=${encodeURIComponent(query)}&count=20&setlang=pt-BR&cc=BR`, { headers: { ...BROWSER_HEADERS, 'User-Agent': UA } });
  return parseBing(res.text);
}

/* ------------------------------------------------------- relevance --- */

const STOP = new Set("the and for with from that this com www http https open source comprar preco preço buy price oferta promoção promocao desconto best melhor official site documentation github 2023 2024 2025 2026 lib library".split(" "));

function tokens(s) {
  return String(s || "").toLowerCase().match(/[a-z]+|[0-9]+/g) || [];
}

/* Product titles repeat the query; a long title that contains every word is a hit. */
function matchesItem(query, item) {
  const want = tokens(query).filter((t) => t.length >= 2 && !STOP.has(t));
  if (!want.length) return "exact";
  const hay = (item.title + " " + (item.category || "")).toLowerCase();
  if (want.every((t) => hay.includes(t))) return "exact";
  return want.some((t) => t.length >= 3 && hay.includes(t)) ? "similar" : null;
}

/* Drop rows a search engine served for somebody else query (Bing does this from a flagged IP). */
function relevant(query, row) {
  const want = tokens(query).filter((t) => t.length >= 3 && !STOP.has(t));
  if (!want.length) return true;
  const hay = (row.title + " " + row.url + " " + (row.snippet || "")).toLowerCase();
  return want.some((t) => hay.includes(t));
}

/* ----------------------------------------------------------- searxng --- */

const SEARX = ["https://searx.be", "https://searxng.site"];
const searxDead = new Map();

function parseSearx(html) {
  const out = [];
  const parts = html.split(/<article[^>]*class="[^"]*result[^"]*"[^>]*>/i).slice(1);
  for (const part of parts) {
    const link = part.match(/<a[^>]+href="(https?:\/\/[^"]+)"/i);
    if (!link) continue;
    const title = (part.match(/<h3[^>]*>([\s\S]*?)<\/h3>/i) || [])[1] || "";
    const body = (part.match(/<p[^>]*class="[^"]*content[^"]*"[^>]*>([\s\S]*?)<\/p>/i) || [])[1] || "";
    out.push({
      source: "web",
      url: decode(link[1]),
      title: decode(title.replace(/<[^>]*>/g, "")).trim().slice(0, 200),
      snippet: decode(body.replace(/<[^>]*>/g, "")).trim().slice(0, 600),
    });
  }
  return out.filter((r) => /^https?:\/\//.test(r.url) && r.title);
}

/* Public SearXNG instances run the engines from their own IP, which is why this works when DDG/Bing flag ours. */
async function searx(query) {
  for (const base of SEARX) {
    if ((searxDead.get(base) || 0) > Date.now()) continue;
    let html;
    try {
      html = (await request(base + "/search?q=" + encodeURIComponent(query), { timeout: 4000 })).text;
    } catch {
      searxDead.set(base, Date.now() + 3600000);
      continue;
    }
    if (/Too Many Requests|rate limit|captcha|Verifying your browser/i.test(html.slice(0, 2000))) {
      searxDead.set(base, Date.now() + 3600000);
      continue;
    }
    const rows = parseSearx(html);
    if (rows.length) return rows.slice(0, 10);
  }
  return [];
}

async function webSearch(query) {
  const rows = await ddg(query);
  if (rows.length) return rows;
  const sx = await searx(query).catch(() => []);
  return sx.length ? sx : bing(query).catch(() => []);
}

/* ------------------------------------------------------------- repos --- */

async function github(query) {
  try {
    const res = await request(`https://api.github.com/search/repositories?q=${encodeURIComponent(query)}&sort=stars&order=desc&per_page=10`, {
      headers: { Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' }
    });
    const json = JSON.parse(res.text);
    return (json.items || []).map((it) => ({
      url: it.html_url,
      title: it.full_name,
      snippet: it.description || '',
      stars: it.stargazers_count,
      language: it.language,
      license: it.license?.spdx_id || null,
      updated: (it.pushed_at || '').slice(0, 10),
      source: 'github'
    }));
  } catch { return []; }
}

async function gitlab(query) {
  try {
    const res = await request(`https://gitlab.com/api/v4/projects?search=${encodeURIComponent(query)}&order_by=star_count&sort=desc&per_page=5`);
    const json = JSON.parse(res.text);
    return (json || []).map((it) => ({
      url: it.web_url,
      title: it.path_with_namespace,
      snippet: it.description || '',
      stars: it.star_count,
      language: null,
      license: it.license?.nickname || null,
      updated: (it.last_activity_at || '').slice(0, 10),
      source: 'gitlab'
    }));
  } catch { return []; }
}

/* ------------------------------------------------------------ search --- */

function dedupe(rows) {
  const seen = new Set();
  const out = [];
  for (const r of rows) {
    const key = (r.url || '').split(/[?#]/)[0].toLowerCase() || r.title.toLowerCase();
    if (!r.url || seen.has(key)) continue;
    seen.add(key);
    out.push(r);
  }
  return out;
}

/* --------------------------------------------------------- registries --- */

/* GitHub/GitLab rate-limit and every search engine flags this IP, but the
   package registries answer plain HTTP requests - so they are the sources
   that actually keep this thing working. */

async function npmPackages(query) {
  try {
    const res = await request('https://registry.npmjs.org/-/v1/search?text=' + encodeURIComponent(query) + '&size=8');
    const json = JSON.parse(res.text);
    return (json.objects || []).map((o) => ({
      url: o.package.links?.npm || ('https://www.npmjs.com/package/' + o.package.name),
      title: o.package.name,
      snippet: o.package.description || '',
      stars: null,
      downloads: o.downloads?.monthly ?? null,
      language: 'JavaScript',
      updated: (o.package.date || '').slice(0, 10),
      source: 'npm'
    }));
  } catch { return []; }
}

async function crates(query) {
  try {
    const res = await request('https://crates.io/api/v1/crates?q=' + encodeURIComponent(query) + '&per_page=8', {
      headers: { 'User-Agent': 'grabcodev (local search ui)' }
    });
    const json = JSON.parse(res.text);
    return (json.crates || []).map((c) => ({
      url: 'https://crates.io/crates/' + c.name,
      title: c.name,
      snippet: c.description || '',
      stars: null,
      downloads: c.downloads ?? null,
      language: 'Rust',
      updated: (c.updated_at || '').slice(0, 10),
      source: 'crates'
    }));
  } catch { return []; }
}

async function pypi(query) {
  try {
    const html = (await request('https://pypi.org/search/?q=' + encodeURIComponent(query))).text;
    const blocks = html.split('class="package-snippet"').slice(1);
    const out = [];
    for (const block of blocks.slice(0, 8)) {
      const name = block.match(/class="package-snippet__name"[^>]*>([^<]+)</);
      const href = block.match(/href="(\/project\/[^"]+)"/);
      const desc = block.match(/class="package-snippet__description"[^>]*>([\s\S]*?)<\//);
      if (!name || !href) continue;
      out.push({
        url: 'https://pypi.org' + href[1],
        title: decode(name[1]).trim(),
        snippet: desc ? decode(desc[1].replace(/<[^>]*>/g, '')).trim().slice(0, 220) : '',
        stars: null,
        language: 'Python',
        source: 'pypi'
      });
    }
    return out;
  } catch { return []; }
}

async function searchSources(q) {
  const [gh, gl, npmRows, crateRows, pypiRows] = await Promise.all([
    github(q),
    gitlab(q),
    npmPackages(q),
    crates(q),
    pypi(q)
  ]);
  const known = dedupe([...gh, ...gl, ...npmRows, ...crateRows, ...pypiRows].filter((r) => relevant(q, r)));
  // the registries answered: no reason to wait on search engines that may be flagged
  if (known.length >= 10) return known.slice(0, 40);
  const [web1, web2, web3] = await Promise.all([
    webSearch(`${q} github open source`),
    webSearch(q),
    webSearch(`${q} documentation official site`)
  ]);
  // repos first (they carry stars/license), then the open web
  return dedupe([...known, ...web1, ...web2, ...web3].filter((r) => relevant(q, r))).slice(0, 40);
}

const KABUM_API = "https://servicespub.prod.api.aws.grupokabum.com.br/catalog/v2/products";

function brl(value) {
  const n = Number(value);
  if (!Number.isFinite(n) || n <= 0) return null;
  const [int, dec] = n.toFixed(2).split(".");
  return "R$ " + int.replace(/\B(?=(\d{3})+(?!\d))/g, ".") + "," + dec;
}

function cleanText(html) {
  return decode(String(html || "").replace(/<br\s*\/?>/gi, " ").replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim());
}

/* KaBuM! serves its own storefront through this catalog endpoint: real titles,
   real prices, real stock. Search engines flag this IP, this does not. */
async function kabum(query) {
  let json;
  try {
    const res = await request(KABUM_API + "?query=" + encodeURIComponent(query) + "&page_size=24&page_number=1", {
      headers: { ...BROWSER_HEADERS, Accept: "application/json", Referer: "https://www.kabum.com.br/" },
      timeout: 9000
    });
    json = JSON.parse(res.text);
  } catch { return []; }

  return (json.data || []).map(({ id, attributes: a }) => {
    const price = Number(a.price_with_discount || a.price);
    const list = Number(a.old_price) || (a.discount_percentage ? Number(a.price) : 0);
    const stock = Number(a.stock) || 0;
    const seller = a.marketplace && a.marketplace.seller_name;
    return {
      url: "https://www.kabum.com.br/produto/" + id + "/" + (a.product_link || ""),
      title: a.title,
      snippet: cleanText(a.description).slice(0, 260),
      category: (a.menu || "").split("/").filter(Boolean).pop() || "store",
      store: seller ? "KaBuM! · " + seller : "KaBuM!",
      price: brl(price),
      originalPrice: list > price ? brl(list) : null,
      discount: list > price ? "-" + Math.round((1 - price / list) * 100) + "%" : null,
      rating: Number(a.average_of_ratings) || null,
      free_shipping: !!a.has_free_shipping,
      availability: a.available ? (stock > 0 && stock <= 3 ? "low_stock" : "in_stock") : "unknown",
      condition: /\busad[oa]\b/i.test(a.title + " " + (a.menu || "")) ? "used" : "new",
      tags: [a.max_installment, a.warranty].filter((t) => typeof t === "string" && t && t !== "Sem Garantia").slice(0, 2),
      source: "kabum"
    };
  }).filter((r) => r.title && r.price);
}

async function searchShopping(q) {
  const rows = await kabum(q);
  const exact = [];
  const close = [];
  for (const row of rows) {
    const kind = matchesItem(q, row);
    if (kind === "exact") exact.push(row);
    else if (kind === "similar") close.push({ ...row, tags: [...row.tags, "similar"] });
  }
  if (exact.length || close.length) return dedupe([...exact, ...close]).slice(0, 24);
  // the store has nothing: fall back to whatever the open web will admit
  const web = await webSearch(`${q} comprar preço`).catch(() => []);
  return dedupe(web.filter((r) => relevant(q, r))).slice(0, 12);
}

const CACHE_TTL = 90 * 1000;
const cache = new Map();
async function searchCached(q, mode) {
  const key = `${mode}:${q.toLowerCase()}`;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < CACHE_TTL) return { ...hit.value, cached: true };
  const results = mode === 'shopping' ? await searchShopping(q) : await searchSources(q);
  cache.set(key, { at: Date.now(), value: { results } });
  if (cache.size > 200) cache.delete(cache.keys().next().value);
  return { results, cached: false };
}

/* --------------------------------------------------------- lm studio --- */

async function lmModels() {
  const read = async (pathname) => {
    const res = await request(`${LM_STUDIO}${pathname}`, { timeout: 2500 });
    return JSON.parse(res.text);
  };
  // native endpoint reports load state; /v1/models does not
  try {
    const data = await read('/api/v0/models');
    const models = (data.data || []).map((m) => ({
      id: m.id, type: m.type, state: m.state, arch: m.arch,
      quantization: m.quantization, context: m.loaded_context_length || m.max_context_length
    }));
    return { online: true, models };
  } catch {
    try {
      const data = await read('/v1/models');
      const models = (data.data || []).map((m) => ({ id: m.id, type: 'llm', state: 'unknown' }));
      return { online: true, models };
    } catch {
      return { online: false, models: [] };
    }
  }
}

/* ------------------------------------------------------------ server --- */

function json(res, status, payload) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(payload));
}

const server = http.createServer(async (req, res) => {
  const parsed = new URL(req.url, `http://${req.headers.host || 'localhost'}`);

  if (parsed.pathname === '/api/search') {
    const query = (parsed.searchParams.get('q') || '').trim();
    const mode = parsed.searchParams.get('mode') === 'shopping' ? 'shopping' : 'sources';
    if (!query) return json(res, 400, { error: 'Query required' });
    try {
      const { results, cached } = await searchCached(query, mode);
      return json(res, 200, { results, total: results.length, cached, mode });
    } catch (err) {
      return json(res, 500, { error: err.message });
    }
  }

  if (parsed.pathname === '/api/models') {
    const lm = await lmModels();
    const chat = lm.models.filter((m) => m.type !== 'embeddings');
    const loaded = chat.filter((m) => m.state === 'loaded');
    return json(res, 200, {
      online: lm.online,
      model: (loaded[0] || chat[0] || null)?.id || null,
      loadedModel: loaded[0]?.id || null,
      models: chat.map(({ id, state, type, quantization, context }) => ({ id, state, type, quantization, context }))
    });
  }

  if (parsed.pathname === '/api/health') {
    const lm = await lmModels();
    return json(res, 200, { status: 'ok', lm: lm.online, models: lm.models.length });
  }

  // LM Studio proxy: no timeout on purpose — a local model may think for minutes.
  // Generation parameters are NOT injected here; LM Studio owns them.
  if (parsed.pathname.startsWith('/v1/')) {
    const target = new URL(LM_STUDIO + parsed.pathname);
    const proxy = http.request(target, {
      method: req.method,
      headers: { 'Content-Type': req.headers['content-type'] || 'application/json', Accept: req.headers.accept || 'application/json' }
    }, (upstream) => {
      res.writeHead(upstream.statusCode || 502, {
        'Content-Type': upstream.headers['content-type'] || 'application/json',
        'Cache-Control': 'no-store'
      });
      upstream.pipe(res);
    });
    proxy.on('error', () => {
      if (!res.headersSent) json(res, 502, { error: 'LM Studio not reachable' });
      else res.end();
    });
    req.pipe(proxy);
    return;
  }

  // static files, confined to client/dist
  let pathname = '/';
  try { pathname = decodeURIComponent(parsed.pathname); } catch { pathname = '/'; }
  if (pathname === '/' || pathname === '') pathname = '/index.html';
  let filePath = path.join(DIST, path.normalize(pathname).replace(/^([/\\])+/, ''));
  if (!filePath.startsWith(DIST + path.sep) || !fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
    filePath = path.join(DIST, 'index.html');
  }
  try {
    const content = fs.readFileSync(filePath);
    res.writeHead(200, {
      'Content-Type': MIME[path.extname(filePath).toLowerCase()] || 'application/octet-stream',
      'Cache-Control': filePath.endsWith('.html') ? 'no-cache' : 'public, max-age=3600'
    });
    res.end(content);
  } catch {
    res.writeHead(404, { 'Content-Type': 'text/plain' });
    res.end('Not found. Run build.bat first.');
  }
});

if (require.main === module) {
  server.listen(PORT, () => {
    console.log('\n  GrabCodev v3 -> http://localhost:' + PORT);
    console.log('  LM Studio  -> ' + LM_STUDIO + ' (URL is hardcoded in server.js)');
    console.log('  Sources    -> DuckDuckGo Lite + HTML, GitHub API, GitLab API');
    console.log('  Shopping   -> DuckDuckGo Lite + HTML\n');
  });
}

module.exports = { searchSources, searchShopping, kabum, matchesItem, webSearch, ddg, ddgLite, ddgHtml, bing, searx, parseSearx, relevant, npmPackages, crates, pypi, github, gitlab, parseDdg, parseBing, lmModels };
