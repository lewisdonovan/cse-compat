import {
  displayLink,
  buildResponse,
  withSiteOperators,
  toGoogleTbs,
} from "../normalize.js";
import {
  BackendError,
  type BackendConfig,
  type SearchBackend,
  type SearchParams,
  type CustomSearchResponse,
  type SearchItem,
} from "../types.js";

const DEFAULT_BASE = "https://serpapi.com/search.json";
const IMAGE_PAGE_SIZE = 100;

export class SerpApiBackend implements SearchBackend {
  readonly name = "serpapi" as const;
  constructor(
    private readonly config: BackendConfig,
    private readonly fetchFn: typeof fetch = fetch,
  ) {
    if (!config.apiKey)
      throw new Error("SerpApi backend requires apiKey (SERPAPI_API_KEY)");
  }

  async search(params: SearchParams): Promise<CustomSearchResponse> {
    const started = Date.now();
    const num = params.num ?? 10;
    const offset = (params.start ?? 1) - 1;
    const isImages = params.searchType === "image";
    const url = new URL(this.config.baseUrl ?? DEFAULT_BASE);
    url.searchParams.set("engine", isImages ? "google_images" : "google");
    url.searchParams.set("q", withSiteOperators(params.q, params));
    url.searchParams.set("api_key", this.config.apiKey!);
    if (isImages) {
      url.searchParams.set("ijn", String(Math.floor(offset / IMAGE_PAGE_SIZE)));
    } else {
      url.searchParams.set("num", String(num));
      if (offset > 0) url.searchParams.set("start", String(offset));
    }
    if (params.gl)
      url.searchParams.set("gl", params.gl.slice(0, 2).toLowerCase());
    if (params.hl) url.searchParams.set("hl", params.hl);
    if (params.lr) url.searchParams.set("lr", params.lr);
    if (params.safe === "active") url.searchParams.set("safe", "active");
    else if (params.safe === "off") url.searchParams.set("safe", "off");
    if (params.filter) url.searchParams.set("filter", params.filter);
    const tbs = toGoogleTbs(params.dateRestrict);
    if (tbs) url.searchParams.set("tbs", tbs);

    let res: Response;
    try {
      res = await this.fetchFn(url, {
        headers: {
          Accept: "application/json",
          ...(this.config.headers ?? {}),
        },
      });
    } catch (err) {
      const msg = String(err).replace(/api_key=[^&\s]+/gi, "api_key=[REDACTED]");
      throw new BackendError("serpapi", `SerpApi request failed: ${msg}`);
    }
    if (!res.ok)
      throw new BackendError(
        "serpapi",
        `SerpApi returned HTTP ${res.status}`,
        res.status === 429 ? 429 : 502,
      );
    const raw = (await res.json()) as Record<string, any>;
    if (raw.error)
      throw new BackendError(
        "serpapi",
        `SerpApi error: ${String(raw.error)}`,
        502,
      );
    const items: SearchItem[] = isImages
      ? mapImages(raw, offset % IMAGE_PAGE_SIZE, num)
      : mapWeb(raw, num);
    const parsedTotal = Number(raw.search_information?.total_results);
    const total = Number.isFinite(parsedTotal)
      ? parsedTotal
      : items.length + offset;
    return buildResponse(params, items, total, Date.now() - started);
  }
}

function mapWeb(raw: Record<string, any>, num: number): SearchItem[] {
  const results: Array<Record<string, any>> = raw.organic_results ?? [];
  return results.slice(0, num).map((r) => {
    const link = String(r.link ?? "");
    return {
      kind: "customsearch#result" as const,
      title: String(r.title ?? ""),
      link,
      displayLink: displayLink(link || String(r.displayed_link ?? "")),
      snippet: String(r.snippet ?? ""),
    };
  });
}

function mapImages(
  raw: Record<string, any>,
  sliceStart: number,
  num: number,
): SearchItem[] {
  const results: Array<Record<string, any>> = raw.images_results ?? [];
  return results.slice(sliceStart, sliceStart + num).map((r) => {
    const link = String(r.original ?? r.link ?? "");
    const contextUrl = String(r.link ?? link);
    const width =
      typeof r.original_width === "number" ? r.original_width : undefined;
    const height =
      typeof r.original_height === "number" ? r.original_height : undefined;
    return {
      kind: "customsearch#result" as const,
      title: String(r.title ?? ""),
      link,
      displayLink: displayLink(link || contextUrl || String(r.source ?? "")),
      snippet: String(r.title ?? r.source ?? ""),
      imageProperties: {
        contextUrl,
        thumbnailUrl: r.thumbnail ? String(r.thumbnail) : undefined,
        width,
        height,
      },
      pagemap: [
        {
          cse_thumbnail: [{ src: String(r.thumbnail ?? "") }],
          cse_image: [
            {
              src: String(r.original ?? ""),
              width,
              height,
            },
          ],
        },
      ],
    };
  });
}
