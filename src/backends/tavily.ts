import { displayLink, buildResponse, parseDateRestrict } from "../normalize.js";
import {
  BackendError,
  type BackendConfig,
  type SearchBackend,
  type SearchParams,
  type CustomSearchResponse,
} from "../types.js";

export class TavilyBackend implements SearchBackend {
  readonly name = "tavily" as const;
  constructor(
    private readonly config: BackendConfig,
    private readonly fetchFn: typeof fetch = fetch,
  ) {
    if (!config.apiKey)
      throw new Error("Tavily backend requires apiKey (TAVILY_API_KEY)");
  }
  async search(params: SearchParams): Promise<CustomSearchResponse> {
    if (params.searchType === "image")
      throw new BackendError(
        "tavily",
        "Tavily does not support searchType=image",
        400,
      );
    const started = Date.now();
    const num = params.num ?? 10;
    const start = params.start ?? 1;
    const want = Math.min(20, start - 1 + num);
    const dr = parseDateRestrict(params.dateRestrict);
    const body: Record<string, unknown> = {
      api_key: this.config.apiKey,
      query: params.q,
      max_results: want,
      search_depth: "basic",
      include_answer: false,
      include_raw_content: false,
      topic: "general",
    };
    if (params.gl) body.country = params.gl.slice(0, 2).toUpperCase();
    if (dr && dr.kind !== "range")
      body.time_range =
        dr.kind === "day"
          ? "day"
          : dr.kind === "week"
            ? "week"
            : dr.kind === "month"
              ? "month"
              : "year";
    if (params.safe === "active") body.safeSearch = true;
    if (params.siteSearch) body.include_domains = [params.siteSearch];
    const excludes = Array.isArray(params.excludeSites)
      ? params.excludeSites
      : params.excludeSites
        ? [params.excludeSites]
        : [];
    if (excludes.length) body.exclude_domains = excludes;
    let res: Response;
    try {
      res = await this.fetchFn(
        this.config.baseUrl ?? "https://api.tavily.com/search",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Accept: "application/json",
            ...(this.config.headers ?? {}),
          },
          body: JSON.stringify(body),
        },
      );
    } catch (err) {
      throw new BackendError("tavily", `Tavily request failed: ${String(err)}`);
    }
    if (!res.ok)
      throw new BackendError(
        "tavily",
        `Tavily returned HTTP ${res.status}`,
        res.status === 429 ? 429 : 502,
      );
    const raw = (await res.json()) as Record<string, any>;
    const all: Array<Record<string, any>> = raw.results ?? [];
    const items = all
      .slice(start - 1, start - 1 + num)
      .map((r) => ({
        kind: "customsearch#result" as const,
        title: String(r.title ?? ""),
        link: String(r.url ?? ""),
        displayLink: displayLink(String(r.url ?? "")),
        snippet: String(r.content ?? ""),
      }));
    const total =
      typeof raw.total_results === "number"
        ? raw.total_results
        : items.length + (start - 1);
    return buildResponse(params, items, total, Date.now() - started);
  }
}
