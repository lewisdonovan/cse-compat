# cse-compat

Drop-in replacement for the Google Custom Search JSON API — same `search()` parameters, same JSON response shape, powered by Brave Search, SerpApi, HasData, SearXNG and Tavily.

[![CI](https://github.com/lewisdonovan/cse-compat/actions/workflows/ci.yml/badge.svg)](https://github.com/lewisdonovan/cse-compat/actions/workflows/ci.yml) [![npm](https://img.shields.io/npm/v/cse-compat)](https://www.npmjs.com/package/cse-compat) [![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE) [![Node](https://img.shields.io/badge/node-%3E%3D20-brightgreen)](package.json)

> Google shuts down the Custom Search JSON API for existing customers on **1 January 2027** ("Existing Custom Search JSON API customers have until January 1, 2027 to transition to an alternative solution" — [Google Custom Search overview](https://developers.google.com/custom-search/v1/overview)). `cse-compat` keeps your existing code working.

## 30-second quick start

```bash
npm install cse-compat
export BRAVE_API_KEY=...   # or SERPAPI_API_KEY / HASDATA_API_KEY / SEARXNG_URL / TAVILY_API_KEY
```

```ts
import { CseCompat } from "cse-compat";

const client = new CseCompat({ backends: [{ type: "brave", apiKey: process.env.BRAVE_API_KEY! }] });
const result = await client.search({ q: "node search", num: 10 });
console.log(result.items?.[0]?.title, result.items?.[0]?.link);
```

Or run a compatible HTTP server — existing apps only change the base URL:

```bash
npx cse-compat serve --port 3000
# GET http://localhost:3000/customsearch/v1?q=node&num=10
```

Docker:

```bash
docker build -t cse-compat .
BRAVE_API_KEY=... docker run -p 3000:3000 cse-compat
```

## Migration guide

For the full migration guide — including what changes on 1 January 2027, provider-by-provider setup (Brave, SerpApi, HasData, SearXNG, Tavily), full field mapping, and known gaps — see [docs/MIGRATION.md](docs/MIGRATION.md).

### From `@googleapis/customsearch`

Before:

```ts
import { customsearch } from "@googleapis/customsearch";
const cse = customsearch({ version: "v1", auth: API_KEY });
const { data } = await cse.cse.list({ cx: CX, q: "node search", num: 10 });
data.items?.[0].title;
```

After (library):

```ts
import { CseCompat } from "cse-compat";
const cse = new CseCompat({ backends: [{ type: "brave", apiKey: process.env.BRAVE_API_KEY! }] });
const data = await cse.search({ q: "node search", num: 10, cx: CX });
data.items?.[0].title;
```

`cx` and `key` are accepted and ignored unless you map `cx` to different backends via `cxBackends`. `data` has the same shape: `kind`, `queries` (including `nextPage` / `previousPage`), `searchInformation`, and `items` with `title`, `link`, `displayLink`, `snippet`, and `pagemap` / `imageProperties` where the backend supports them.

After (server — zero code changes except the base URL):

```ts
const res = await fetch("http://localhost:3000/customsearch/v1?q=node%20search&num=10&cx=YOUR_CX");
const data = await res.json();
```

## API reference

### `new CseCompat(options)`

| Option       | Type                                               | Notes                                                                                                         |
| ------------ | -------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| `backends`   | `BackendConfig \| BackendConfig[]`                 | Ordered fallback list. First success wins; a backend error falls through to the next.                         |
| `cacheTtlMs` | `number`                                           | In-memory response cache TTL. Default `0` (off). The server defaults to 300000 (5 minutes) for stable paging. |
| `fetch`      | `typeof fetch`                                     | Injectable fetch (tests).                                                                                     |
| `cxBackends` | `Record<string, BackendConfig \| BackendConfig[]>` | Route a request by its `cx` value.                                                                            |

`CseCompat.fromEnv()` builds a client from `BRAVE_API_KEY`, `SERPAPI_API_KEY`, `HASDATA_API_KEY`, `SEARXNG_URL`, `TAVILY_API_KEY` and `CSE_BACKENDS` (comma-separated order, default `brave,serpapi,hasdata,searxng,tavily`).

### `search(params): Promise<CustomSearchResponse>`

Accepts the customsearch/v1 parameters: `q` (required), `num` (max 10), `start`, `lr`, `gl`, `cr`, `hl`, `safe` (`active`/`medium`/`off`), `dateRestrict` (`d1`, `d7`, `m1`, `y1`, or other `dN`/`mN`/`yN`), `siteSearch`, `excludeSites`, `searchType` (`web`/`image`), `fileType`, `filter`, `sort`, `exactTerms`, `orTerms`, `relatedTerms`, plus `cx`/`key` for compatibility. Unknown parameters are ignored.

### Backends

| Backend               | Config                           | Image search |
| --------------------- | -------------------------------- | ------------ |
| Brave Search API      | `{ type: "brave", apiKey }`      | Yes          |
| SerpApi               | `{ type: "serpapi", apiKey }`    | Yes          |
| HasData               | `{ type: "hasdata", apiKey }`    | Yes          |
| SearXNG (self-hosted) | `{ type: "searxng", baseUrl }`   | Yes          |
| Tavily                | `{ type: "tavily", apiKey }`     | No           |

#### Provider usage examples

```ts
import { CseCompat } from "cse-compat";

// Brave Search
const brave = new CseCompat({
  backends: [{ type: "brave", apiKey: process.env.BRAVE_API_KEY! }],
});

// SerpApi (Google Search & Google Images)
const serpapi = new CseCompat({
  backends: [{ type: "serpapi", apiKey: process.env.SERPAPI_API_KEY! }],
});

// HasData (Google SERP & Google Images)
const hasdata = new CseCompat({
  backends: [{ type: "hasdata", apiKey: process.env.HASDATA_API_KEY! }],
});
```

### Parameter mapping and gaps

| Parameter                                                       | Brave                                           | SerpApi                                     | HasData                                     | SearXNG                                                         | Tavily                                                                     |
| --------------------------------------------------------------- | ----------------------------------------------- | ------------------------------------------- | ------------------------------------------- | --------------------------------------------------------------- | -------------------------------------------------------------------------- |
| `q`, `num`, `start`                                             | `count` / `offset`                              | `num` / `start` (`ijn` + slice for images)  | `num` / `start` (`ijn` + slice for images)  | `pageno` (10/page) + slicing                                    | `max_results` (max 20) + slicing; paging beyond 20 results is not possible |
| `lr` / `hl`                                                     | `search_lang` / `ui_lang`                       | `lr` / `hl`                                 | `lr` / `hl`                                 | `language`                                                      | Not supported                                                              |
| `gl`                                                            | `country`                                       | `gl`                                        | `gl`                                        | Not supported                                                   | `country`                                                                  |
| `cr`                                                            | Not supported                                   | Not supported                               | Not supported                               | Not supported                                                   | Not supported                                                              |
| `safe`                                                          | `strict` / `moderate` / `off`                   | `active` / `off`                            | `active` / `off`                            | `2` / `1` / `0`                                                 | Boolean `safeSearch` (active only)                                         |
| `dateRestrict`                                                  | `freshness` (`pd`/`pw`/`pm`/`py` or date range) | `tbs` (`qdr:d`/`w`/`m`/`y` or `cdr:1,...`)  | `tbs` (`qdr:d`/`w`/`m`/`y` or `cdr:1,...`)  | `time_range` (`day`/`week`/`month`/`year`; other spans dropped) | `time_range` (`day`/`week`/`month`/`year`; other spans dropped)            |
| `siteSearch` / `excludeSites`                                   | `site:` / `-site:` operators                    | `site:` / `-site:` operators                | `site:` / `-site:` operators                | `site:` / `-site:` operators                                    | `include_domains` / `exclude_domains`                                      |
| `searchType=image`                                              | Images endpoint                                 | `engine=google_images`                      | `/scrape/google/images`                     | `categories=images`                                             | Not supported (HTTP 400)                                                   |
| `filter`                                                        | Not supported                                   | `filter`                                    | `filter`                                    | Not supported                                                   | Not supported                                                              |
| `fileType`, `sort`, `exactTerms`, `orTerms`, `relatedTerms`     | Not supported                                   | Not supported                               | Not supported                               | Not supported                                                   | Not supported                                                              |

Other gaps: no `searchInformation.totalResults` from Brave or Tavily — the value is estimated from the page returned. `pagemap` is populated only for image results. See [docs/MIGRATION.md](docs/MIGRATION.md) for the full field mapping and migration notes.

### Server

`npx cse-compat serve [--port 3000] [--host 127.0.0.1] [--backend brave|serpapi|hasdata|searxng|tavily] [--cache-ttl-ms 300000]`

Serves `GET /customsearch/v1` and `GET /healthz`, returns Google-style error bodies (`{ error: { code, message, errors } }`), and enables CORS. Or embed it: `import { startServer } from "cse-compat/server"`.

### CLI

```bash
cse-compat search "node search" --num 5
cse-compat serve --port 3000
```

## Comparison

|                                | cse-compat             | cse-bridge         | Raw Brave / Tavily SDKs |
| ------------------------------ | ---------------------- | ------------------ | ----------------------- |
| customsearch/v1 response shape | Yes                    | Yes (SearXNG only) | No                      |
| Multiple backends + fallback   | Brave, SerpApi, HasData, SearXNG, Tavily | SearXNG only       | One API each            |
| Image search                   | Yes (Brave, SerpApi, HasData, SearXNG)   | No                 | Depends                 |
| HTTP server / Docker           | Yes                    | Yes                | No                      |
| TypeScript types               | Full                   | No                 | Partial                 |

## FAQ

**Does this use Google's Custom Search API?** No. It queries whichever backend you configure (Brave, SerpApi, HasData, SearXNG, or Tavily).

**What about my `cx` / API key?** They are accepted for compatibility. The server routes by `cx` only if you configure `cxBackends`; otherwise any `cx` works.

**Is `totalResults` exact?** SerpApi, HasData, and SearXNG return their reported totals. Brave and Tavily do not return a total, so the value is estimated. Paging via `queries.nextPage` still works.

**Which backend should I pick?** Brave for a managed independent index with images; SerpApi or HasData for Google SERP parity; SearXNG if you self-host and want no third-party key; Tavily if you already use it for AI/RAG.

**How do I sponsor?** See [GitHub Sponsors](https://github.com/sponsors/lewisdonovan).

## Development

```bash
pnpm install
pnpm check        # lint + typecheck + tests
pnpm test:coverage
pnpm build
```

Tests use recorded fixtures only — no live network calls. See [RELEASING.md](RELEASING.md) for release setup.

## Licence

MIT.
