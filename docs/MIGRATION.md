# Migrating from Google Custom Search JSON API to `cse-compat`

## What changes on 1 January 2027

Google is shutting down the Custom Search JSON API (`customsearch/v1`) for existing customers on **1 January 2027**:

> "Existing Custom Search JSON API customers have until January 1, 2027 to transition to an alternative solution."
> — [Google Custom Search JSON API overview](https://developers.google.com/custom-search/v1/overview)

The API is closed to new customers, and requests to `https://www.googleapis.com/customsearch/v1` (whether made directly over HTTP or through `@googleapis/customsearch`) will stop working after the cutoff date.

`cse-compat` preserves the `customsearch/v1` request parameters and JSON response shape (`kind`, `queries`, `searchInformation`, `items`) while routing queries to a supported search provider.

---

## Switch in a few lines

Install the package (Node.js 20+):

```bash
npm install cse-compat
```

### Option 1: Drop-in library replacement (from `@googleapis/customsearch`)

Before:

```ts
import { customsearch } from "@googleapis/customsearch";

const cse = customsearch({ version: "v1", auth: process.env.GOOGLE_API_KEY });
const { data } = await cse.cse.list({
  cx: process.env.GOOGLE_CX,
  q: "node search",
  num: 10,
});
console.log(data.items?.[0]?.title, data.items?.[0]?.link);
```

After:

```ts
import { CseCompat } from "cse-compat";

const cse = new CseCompat({
  backends: [{ type: "brave", apiKey: process.env.BRAVE_API_KEY! }],
});
const data = await cse.search({
  cx: process.env.GOOGLE_CX,
  q: "node search",
  num: 10,
});
console.log(data.items?.[0]?.title, data.items?.[0]?.link);
```

### Option 2: Compatible HTTP server (no application code changes)

If your app calls `GET https://www.googleapis.com/customsearch/v1?...` directly (from any language), run the built-in server and point your base URL at it:

```bash
BRAVE_API_KEY=... npx cse-compat serve --port 3000
```

```ts
// Before: https://www.googleapis.com/customsearch/v1?q=node+search&num=10&cx=...&key=...
// After:
const res = await fetch(
  "http://localhost:3000/customsearch/v1?q=node%20search&num=10&cx=YOUR_CX",
);
const data = await res.json();
```

You can also embed the server in an existing Node.js process with `startServer()` from `cse-compat/server`.

### Option 3: Fallback chain and `cx` routing

Pass an array of backends for automatic fallback, or map specific Programmable Search Engine `cx` IDs to different backends:

```ts
import { CseCompat } from "cse-compat";

const cse = new CseCompat({
  backends: [
    { type: "brave", apiKey: process.env.BRAVE_API_KEY! },
    { type: "serpapi", apiKey: process.env.SERPAPI_API_KEY! },
  ],
  cxBackends: {
    "my-images-cx": { type: "hasdata", apiKey: process.env.HASDATA_API_KEY! },
  },
  cacheTtlMs: 300_000, // optional: 5-minute in-memory cache for stable paging
});
```

---

## Choosing a provider

`cse-compat` supports five search backends. Pass your API key or base URL directly in code, or let `CseCompat.fromEnv()` read the environment variables listed below.

### Brave Search (`brave`)

Managed web and image search API backed by Brave's independent index.

- **Config:** `{ type: "brave", apiKey }` (env: `BRAVE_API_KEY`)
- **Authentication:** `X-Subscription-Token` HTTP header
- **Capabilities:** Web search and image search (`searchType: "image"`), country (`gl`), language (`lr`, `hl`), safe search, freshness (`dateRestrict`), and `site:` / `-site:` operators.
- **Docs & pricing:** [Brave Search API documentation](https://api-dashboard.search.brave.com/app/documentation) · [Official pricing page](https://brave.com/search/api/)

```ts
const cse = new CseCompat({
  backends: [{ type: "brave", apiKey: process.env.BRAVE_API_KEY! }],
});
```

### SerpApi (`serpapi`)

Managed Google SERP API returning structured Google Search and Google Images results.

- **Config:** `{ type: "serpapi", apiKey }` (env: `SERPAPI_API_KEY`)
- **Authentication:** `api_key` request parameter (as required by SerpApi's REST API; avoid logging outbound request URLs).
- **Capabilities:** Web search (`engine=google`) and image search (`engine=google_images`), country (`gl`), language (`hl`, `lr`), safe search, date filters (`tbs=qdr:...`), duplicate filter (`filter`), and `site:` / `-site:` operators. Returns Google-reported `totalResults` when present.
- **Docs & pricing:** [SerpApi Google Search API documentation](https://serpapi.com/search-api) · [Official pricing page](https://serpapi.com/pricing)

```ts
const cse = new CseCompat({
  backends: [{ type: "serpapi", apiKey: process.env.SERPAPI_API_KEY! }],
});
```

### HasData (`hasdata`)

Managed Google SERP and Google Images scraping API returning structured JSON.

- **Config:** `{ type: "hasdata", apiKey }` (env: `HASDATA_API_KEY`)
- **Authentication:** `x-api-key` HTTP header
- **Capabilities:** Web search (`/scrape/google/serp`) and image search (`/scrape/google/images`), country (`gl`), language (`hl`, `lr`), safe search, date filters (`tbs=qdr:...`), duplicate filter (`filter`), and `site:` / `-site:` operators. Returns Google-reported `totalResults` when present.
- **Docs & pricing:** [HasData API documentation](https://docs.hasdata.com/) · [Official pricing page](https://hasdata.com/pricing)

```ts
const cse = new CseCompat({
  backends: [{ type: "hasdata", apiKey: process.env.HASDATA_API_KEY! }],
});
```

### SearXNG (`searxng`)

Open-source, self-hosted metasearch engine with no third-party API key requirement.

- **Config:** `{ type: "searxng", baseUrl }` (env: `SEARXNG_URL`)
- **Authentication:** None by default (pass custom `headers` if your instance is behind auth). Your SearXNG instance must have `json` enabled in `search.formats`.
- **Capabilities:** Web search and image search (`categories=images`), language (`lr`/`hl`), safe search, standard date spans (`day`/`week`/`month`/`year`), and `site:` / `-site:` operators.
- **Docs:** [SearXNG documentation](https://docs.searxng.org/)

```ts
const cse = new CseCompat({
  backends: [{ type: "searxng", baseUrl: "http://localhost:8080" }],
});
```

### Tavily (`tavily`)

Managed search API built for AI and RAG applications.

- **Config:** `{ type: "tavily", apiKey }` (env: `TAVILY_API_KEY`)
- **Authentication:** `api_key` in the JSON POST body
- **Capabilities:** Web search only, country (`gl`), safe search (`active`), standard date spans (`day`/`week`/`month`/`year`), and native `include_domains` / `exclude_domains`.
- **Limitations:** Does not support `searchType: "image"` (returns HTTP 400). Caps total results at 20 (`start - 1 + num <= 20`).
- **Docs & pricing:** [Tavily documentation](https://docs.tavily.com/) · [Official website & pricing](https://tavily.com/)

```ts
const cse = new CseCompat({
  backends: [{ type: "tavily", apiKey: process.env.TAVILY_API_KEY! }],
});
```

---

## Request parameter mapping

| CSE parameter | Brave | SerpApi | HasData | SearXNG | Tavily |
| --- | --- | --- | --- | --- | --- |
| `q` | `q` | `q` | `q` | `q` | `query` |
| `num` (max 10) | `count` | `num` | `num` | Sliced from page of 10 | `max_results` + slice |
| `start` (1-based) | `offset` (`start - 1`) | `start` (`start - 1`) / `ijn` for images | `start` (`start - 1`) / `ijn` for images | `pageno` + slice | Sliced (max 20 total) |
| `gl` | `country` | `gl` | `gl` | Ignored | `country` |
| `hl` | `ui_lang` | `hl` | `hl` | `language` (fallback) | Ignored |
| `lr` | `search_lang` | `lr` | `lr` | `language` | Ignored |
| `safe` | `safesearch` (`strict`/`moderate`/`off`) | `safe` (`active`/`off`) | `safe` (`active`/`off`) | `safesearch` (`2`/`1`/`0`) | `safeSearch: true` (`active` only) |
| `dateRestrict` | `freshness` (`pd`/`pw`/`pm`/`py` or range) | `tbs` (`qdr:d`/`w`/`m`/`y` or `cdr:1,...`) | `tbs` (`qdr:d`/`w`/`m`/`y` or `cdr:1,...`) | `time_range` (`day`/`week`/`month`/`year`) | `time_range` (`day`/`week`/`month`/`year`) |
| `siteSearch` / `excludeSites` | `site:` / `-site:` in `q` | `site:` / `-site:` in `q` | `site:` / `-site:` in `q` | `site:` / `-site:` in `q` | `include_domains` / `exclude_domains` |
| `searchType=image` | `/images/search` | `engine=google_images` | `/scrape/google/images` | `categories=images` | Not supported (HTTP 400) |
| `filter` (`"0"`/`"1"`) | Ignored | `filter` | `filter` | Ignored | Ignored |
| `cx` / `key` | Accepted, ignored (or used by `cxBackends`) | Accepted, ignored (or used by `cxBackends`) | Accepted, ignored (or used by `cxBackends`) | Accepted, ignored (or used by `cxBackends`) | Accepted, ignored (or used by `cxBackends`) |
| `cr`, `fileType`, `sort`, `exactTerms`, `orTerms`, `relatedTerms` | Ignored | Ignored | Ignored | Ignored | Ignored |

---

## Response field mapping

`cse-compat` normalizes every backend response into `CustomSearchResponse`:

| CSE response field | Mapping in `cse-compat` |
| --- | --- |
| `kind` | Always `"customsearch#search"` |
| `queries.request` | Populated with `searchTerms: [q]`, `count`, `startIndex`, `titleType: "search"` |
| `queries.nextPage` | Present when `items.length >= num` with `startIndex: start + num` |
| `queries.previousPage` | Present when `start > 1` with `startIndex: Math.max(1, start - num)` |
| `searchInformation.searchTime` / `formattedSearchTime` | Measured round-trip elapsed time |
| `searchInformation.totalResults` / `formattedTotalResults` | Provider-reported total when available (SerpApi, HasData, SearXNG); estimated from `items.length + offset` otherwise |
| `items[].kind` | Always `"customsearch#result"` |
| `items[].title` | Result title |
| `items[].link` | Result URL (direct image URL for image search when available) |
| `items[].displayLink` | Hostname extracted from `link` (without leading `www.`) |
| `items[].snippet` | Result description / snippet |
| `items[].htmlSnippet` | Escaped snippet (populated on Brave web results) |
| `items[].imageProperties` | Populated for image searches (`contextUrl`, `thumbnailUrl`, `width`, `height`, etc. where provided) |
| `items[].pagemap` | Populated for image searches with `cse_thumbnail` and `cse_image` |

---

## Known gaps

- **`totalResults` accuracy:** Brave and Tavily do not return an exact total result count; `cse-compat` estimates it from the returned page so pagination still works. SerpApi, HasData, and SearXNG pass through their reported total when present.
- **`pagemap` on web results:** `pagemap` is populated for image results (`cse_thumbnail`, `cse_image`) only. Structured `metatags` / OpenGraph blocks from Google's `pagemap` are not synthesized for web results.
- **Unpopulated optional fields:** `htmlTitle`, `formattedUrl`, `cacheId`, `mime`, `fileFormat`, `spelling`, `context`, and `url` template metadata are not populated.
- **Unsupported query parameters:** `cr`, `fileType`, `sort`, `exactTerms`, `orTerms`, and `relatedTerms` are accepted without error for drop-in compatibility, but are not forwarded to backends. (You can still include Google operators like `filetype:pdf` or `"exact phrase"` directly inside `q`.)
- **Pagination limits:** Tavily caps `max_results` at 20, so paging past result 20 is not possible on Tavily. On image endpoints that paginate by page index (SerpApi and HasData `ijn`), `cse-compat` slices the requested `start`/`num` window from the returned page.
- **Image search on Tavily:** Tavily does not support `searchType: "image"` and throws a `BackendError` with status `400`. Configure a backend that supports image search (or route image queries via `cxBackends`) if your app uses `searchType: "image"`.
- **Programmable Search Engine (`cx`) rules:** `cse-compat` does not replicate Google PSE control-panel rules (refinements, promotions, or domain lists configured in the Google console). Use `siteSearch`, `excludeSites`, or `cxBackends` in code instead.
