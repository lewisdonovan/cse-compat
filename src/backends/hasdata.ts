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

const DEFAULT_BASE = "https://api.hasdata.com/scrape/google";
const IMAGE_PAGE_SIZE = 100;

export class HasDataBackend implements SearchBackend {
  readonly name = "hasdata" as const;
  constructor(
    private readonly config: BackendConfig,
    private readonly fetchFn: typeof fetch = fetch,
  ) {
    if (!config.apiKey)
      throw new Error("HasData backend requires apiKey (HASDATA_API_KEY)");
  }

  async search(params: SearchParams): Promise<CustomSearchResponse> {
    const started = Date.now();
    const num = params.num ?? 10;
    const offset = (params.start ?? 1) - 1;
    const isImages = params.searchType === "image";
    const base = (this.config.baseUrl ?? DEFAULT_BASE).replace(/\/$/, "");
    const url = new URL(`${base}/${isImages ? "images" : "serp"}`);
    url.searchParams.set("q", withSiteOperators(params.q, params));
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
          "x-api-key": this.config.apiKey!,
          Accept: "application/json",
          ...(this.config.headers ?? {}),
        },
      });
    } catch (err) {
      throw new BackendError("hasdata", `HasData request failed: ${String(err)}`);
    }
    if (!res.ok)
      throw new BackendError(
        "hasdata",
        `HasData returned HTTP ${res.status}`,
        res.status === 429 ? 429 : 502,
      );
    const raw = (await res.json()) as Record<string, any>;
    const items: SearchItem[] = isImages
      ? mapImages(raw, offset % IMAGE_PAGE_SIZE, num)
      : mapWeb(raw, num);
    const parsedTotal = Number(raw.searchInformation?.totalResults);
    const total = Number.isFinite(parsedTotal)
      ? parsedTotal
      : items.length + offset;
    return buildResponse(params, items, total, Date.now() - started);
  }
}

function mapWeb(raw: Record<string, any>, num: number): SearchItem[] {
  const results: Array<Record<string, any>> =
    raw.organicResults ?? raw.organic ?? [];
  return results.slice(0, num).map((r) => {
    const link = String(r.link ?? "");
    return {
      kind: "customsearch#result" as const,
      title: String(r.title ?? ""),
      link,
      displayLink: displayLink(link || String(r.displayedLink ?? "")),
      snippet: String(r.snippet ?? ""),
    };
  });
}

function mapImages(
  raw: Record<string, any>,
  sliceStart: number,
  num: number,
): SearchItem[] {
  const results: Array<Record<string, any>> =
    raw.imagesResults ?? raw.images_results ?? [];
  return results.slice(sliceStart, sliceStart + num).map((r) => {
    const link = String(r.original ?? r.link ?? "");
    const contextUrl = String(r.link ?? link);
    const rawWidth = r.originalWidth ?? r.original_width;
    const rawHeight = r.originalHeight ?? r.original_height;
    const width = typeof rawWidth === "number" ? rawWidth : undefined;
    const height = typeof rawHeight === "number" ? rawHeight : undefined;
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
