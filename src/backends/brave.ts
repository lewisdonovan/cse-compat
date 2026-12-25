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

const DEFAULT_BASE = "https://api.search.brave.com/res/v1";

export class BraveBackend implements SearchBackend {
  readonly name = "brave" as const;
  constructor(
    private readonly config: BackendConfig,
    private readonly fetchFn: typeof fetch = fetch,
  ) {
    if (!config.apiKey)
      throw new Error("Brave backend requires apiKey (BRAVE_API_KEY)");
  }
  async search(params: SearchParams): Promise<CustomSearchResponse> {
    const started = Date.now();
    const num = params.num ?? 10;
    const offset = (params.start ?? 1) - 1;
    const isImages = params.searchType === "image";
    const url = new URL(
      `${this.config.baseUrl ?? DEFAULT_BASE}/${isImages ? "images/search" : "web/search"}`,
    );
    url.searchParams.set("q", withSiteOperators(params.q, params));
    url.searchParams.set("count", String(Math.min(20, num)));
    url.searchParams.set("offset", String(offset));
    if (params.gl)
      url.searchParams.set("country", params.gl.slice(0, 2).toUpperCase());
    if (params.lr) url.searchParams.set("search_lang", params.lr);
    if (params.hl) url.searchParams.set("ui_lang", params.hl);
    if (params.safe === "active") url.searchParams.set("safesearch", "strict");
    else if (params.safe === "medium")
      url.searchParams.set("safesearch", "moderate");
    else if (params.safe === "off") url.searchParams.set("safesearch", "off");
    const dr = parseDateRestrict(params.dateRestrict);
    if (dr) {
      if (dr.kind === "day") url.searchParams.set("freshness", "pd");
      else if (dr.kind === "week") url.searchParams.set("freshness", "pw");
      else if (dr.kind === "month") url.searchParams.set("freshness", "pm");
      else if (dr.kind === "year") url.searchParams.set("freshness", "py");
      else if (dr.from && dr.to)
        url.searchParams.set("freshness", `${dr.from}to${dr.to}`);
    }
    if (!isImages) url.searchParams.set("result_filter", "web");
    let res: Response;
    try {
      res = await this.fetchFn(url, {
        headers: {
          "X-Subscription-Token": this.config.apiKey!,
          Accept: "application/json",
          ...(this.config.headers ?? {}),
        },
      });
    } catch (err) {
      throw new BackendError("brave", `Brave request failed: ${String(err)}`);
    }
    if (!res.ok)
      throw new BackendError(
        "brave",
        `Brave returned HTTP ${res.status}`,
        res.status === 429 ? 429 : 502,
      );
    const raw = (await res.json()) as Record<string, any>;
    const items: SearchItem[] = isImages ? mapImages(raw) : mapWeb(raw);
    const total = Number(
      raw.web?.total ?? raw.total ?? raw.images?.total ?? items.length + offset,
    );
    return buildResponse(
      params,
      items,
      Number.isFinite(total) ? total : items.length + offset,
      Date.now() - started,
    );
  }
}

function mapWeb(raw: Record<string, any>): SearchItem[] {
  const results: Array<Record<string, any>> = raw.web?.results ?? [];
  return results.map((r) => ({
    kind: "customsearch#result" as const,
    title: String(r.title ?? ""),
    link: String(r.url ?? ""),
    displayLink: displayLink(String(r.url ?? "")),
    snippet: String(r.description ?? ""),
    htmlSnippet: String(r.description ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;"),
  }));
}

function mapImages(raw: Record<string, any>): SearchItem[] {
  const results: Array<Record<string, any>> = raw.images?.results ?? [];
  return results.map((r) => {
    const link = String(r.properties?.url ?? r.source ?? r.url ?? "");
    return {
      kind: "customsearch#result" as const,
      title: String(r.title ?? ""),
      link,
      displayLink: displayLink(link || String(r.thumbnail?.src ?? "")),
      snippet: String(r.description ?? r.title ?? ""),
      imageProperties: {
        contextUrl: String(r.page_url ?? link),
        thumbnailUrl: r.thumbnail?.src ? String(r.thumbnail.src) : undefined,
        thumbnailWidth:
          typeof r.thumbnail?.width === "number"
            ? r.thumbnail.width
            : undefined,
        thumbnailHeight:
          typeof r.thumbnail?.height === "number"
            ? r.thumbnail.height
            : undefined,
        width:
          typeof r.properties?.width === "number"
            ? r.properties.width
            : undefined,
        height:
          typeof r.properties?.height === "number"
            ? r.properties.height
            : undefined,
        type: r.properties?.type ? String(r.properties.type) : undefined,
      },
      pagemap: [
        {
          cse_thumbnail: [
            {
              src: String(r.thumbnail?.src ?? ""),
              width:
                typeof r.thumbnail?.width === "number"
                  ? String(r.thumbnail.width)
                  : undefined,
              height:
                typeof r.thumbnail?.height === "number"
                  ? String(r.thumbnail.height)
                  : undefined,
            },
          ],
          cse_image: [
            {
              src: String(r.properties?.url ?? ""),
              width:
                typeof r.properties?.width === "number"
                  ? r.properties.width
                  : undefined,
              height:
                typeof r.properties?.height === "number"
                  ? r.properties.height
                  : undefined,
            },
          ],
        },
      ],
    };
  });
}
