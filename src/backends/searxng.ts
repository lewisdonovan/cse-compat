import {
  displayLink,
  buildResponse,
  withSiteOperators,
  parseDateRestrict,
} from "../normalize.js";
import {
  BackendError,
  type BackendConfig,
  type SearchBackend,
  type SearchParams,
  type CustomSearchResponse,
  type SearchItem,
} from "../types.js";

const PAGE_SIZE = 10;

export class SearxngBackend implements SearchBackend {
  readonly name = "searxng" as const;
  constructor(
    private readonly config: BackendConfig,
    private readonly fetchFn: typeof fetch = fetch,
  ) {
    if (!config.baseUrl)
      throw new Error("SearXNG backend requires baseUrl (SEARXNG_URL)");
  }
  async search(params: SearchParams): Promise<CustomSearchResponse> {
    const started = Date.now();
    const num = params.num ?? 10;
    const start = params.start ?? 1;
    const url = new URL(`${this.config.baseUrl!.replace(/\/$/, "")}/search`);
    url.searchParams.set("q", withSiteOperators(params.q, params));
    url.searchParams.set("format", "json");
    url.searchParams.set(
      "pageno",
      String(Math.floor((start - 1) / PAGE_SIZE) + 1),
    );
    url.searchParams.set(
      "safesearch",
      params.safe === "active" ? "2" : params.safe === "medium" ? "1" : "0",
    );
    if (params.searchType === "image")
      url.searchParams.set("categories", "images");
    const lang = params.lr ?? params.hl;
    if (lang) url.searchParams.set("language", lang);
    const dr = parseDateRestrict(params.dateRestrict);
    if (dr)
      url.searchParams.set(
        "time_range",
        dr.kind === "day"
          ? "day"
          : dr.kind === "week"
            ? "week"
            : dr.kind === "month"
              ? "month"
              : dr.kind === "year"
                ? "year"
                : "day",
      );
    if (url.searchParams.get("time_range") === "")
      url.searchParams.delete("time_range");
    let res: Response;
    try {
      res = await this.fetchFn(url, {
        headers: { Accept: "application/json", ...(this.config.headers ?? {}) },
      });
    } catch (err) {
      throw new BackendError(
        "searxng",
        `SearXNG request failed: ${String(err)}`,
      );
    }
    if (!res.ok)
      throw new BackendError(
        "searxng",
        `SearXNG returned HTTP ${res.status}`,
        res.status === 429 ? 429 : 502,
      );
    const raw = (await res.json()) as Record<string, any>;
    const all: Array<Record<string, any>> = raw.results ?? [];
    const items = all
      .slice((start - 1) % PAGE_SIZE, ((start - 1) % PAGE_SIZE) + num)
      .map((r) => mapItem(r, params.searchType === "image"));
    const total =
      typeof raw.number_of_results === "number"
        ? raw.number_of_results
        : items.length + (start - 1);
    return buildResponse(params, items, total, Date.now() - started);
  }
}

function mapItem(r: Record<string, any>, isImages: boolean): SearchItem {
  const link = String(r.url ?? r.img_src ?? "");
  const item: SearchItem = {
    kind: "customsearch#result",
    title: String(r.title ?? ""),
    link,
    displayLink: displayLink(link),
    snippet: String(r.content ?? ""),
  };
  if (isImages) {
    item.imageProperties = {
      contextUrl: link,
      thumbnailUrl: r.thumbnail_src
        ? String(r.thumbnail_src)
        : r.img_src
          ? String(r.img_src)
          : undefined,
    };
    item.pagemap = [
      {
        cse_thumbnail: [{ src: String(r.thumbnail_src ?? r.img_src ?? "") }],
        cse_image: [{ src: String(r.img_src ?? "") }],
      },
    ];
  }
  return item;
}
