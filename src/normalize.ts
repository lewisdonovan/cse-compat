import type {
  SearchParams,
  SearchItem,
  SearchQueries,
  SearchInformation,
  CustomSearchResponse,
} from "./types.js";

export function displayLink(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

export function formatNumber(value: number): string {
  return new Intl.NumberFormat("en-US").format(Math.max(0, Math.floor(value)));
}

export function searchTimeString(seconds: number): string {
  return seconds < 1
    ? `${Math.max(1, Math.round(seconds * 1000))} ms`
    : `${seconds.toFixed(2)} seconds`;
}

export function parseDateRestrict(
  value?: string,
):
  | {
      kind: "day" | "week" | "month" | "year" | "range";
      count?: number;
      from?: string;
      to?: string;
    }
  | undefined {
  if (!value) return undefined;
  const m = /^([dmy])(\d+)$/.exec(value);
  if (!m) return undefined;
  const count = Number(m[2]);
  const kind = m[1] === "d" ? "day" : m[1] === "m" ? "month" : "year";
  if (
    (kind === "day" && (count === 1 || count === 7)) ||
    (kind === "month" && count === 1) ||
    (kind === "year" && count === 1)
  )
    return { kind: count === 7 ? "week" : kind, count };
  const to = new Date();
  const from = new Date(to);
  if (kind === "day") from.setDate(from.getDate() - count + 1);
  else if (kind === "month") from.setMonth(from.getMonth() - count);
  else from.setFullYear(from.getFullYear() - count);
  const iso = (d: Date) => d.toISOString().slice(0, 10);
  return { kind: "range", count, from: iso(from), to: iso(to) };
}

export function toGoogleTbs(dateRestrict?: string): string | undefined {
  const dr = parseDateRestrict(dateRestrict);
  if (!dr) return undefined;
  if (dr.kind === "day") return "qdr:d";
  if (dr.kind === "week") return "qdr:w";
  if (dr.kind === "month") return "qdr:m";
  if (dr.kind === "year") return "qdr:y";
  if (dr.from && dr.to) {
    const fmt = (iso: string) => {
      const [y, m, d] = iso.split("-");
      return `${Number(m)}/${Number(d)}/${y}`;
    };
    return `cdr:1,cd_min:${fmt(dr.from)},cd_max:${fmt(dr.to)}`;
  }
  return undefined;
}

export function buildQueries(
  params: SearchParams,
  hasMore: boolean,
): SearchQueries {
  const num = params.num ?? 10;
  const start = params.start ?? 1;
  const base: SearchQueries["request"][number] = {
    searchTerms: [params.q],
    count: num,
    startIndex: start,
    titleType: "search",
  };
  const queries: SearchQueries = { request: [base] };
  if (hasMore) queries.nextPage = [{ ...base, startIndex: start + num }];
  if (start > 1)
    queries.previousPage = [{ ...base, startIndex: Math.max(1, start - num) }];
  return queries;
}

export function buildInfo(
  totalResults: number,
  elapsedMs: number,
): SearchInformation {
  const seconds = elapsedMs / 1000;
  return {
    searchTime: seconds,
    formattedSearchTime: searchTimeString(seconds),
    totalResults: String(Math.max(0, Math.floor(totalResults))),
    formattedTotalResults: formatNumber(totalResults),
  };
}

export function buildResponse(
  params: SearchParams,
  items: SearchItem[],
  totalResults: number,
  elapsedMs: number,
): CustomSearchResponse {
  return {
    kind: "customsearch#search",
    queries: buildQueries(params, items.length >= (params.num ?? 10)),
    searchInformation: buildInfo(totalResults, elapsedMs),
    ...(items.length ? { items } : {}),
  };
}

export function withSiteOperators(q: string, params: SearchParams): string {
  let query = q;
  if (params.siteSearch) query += ` site:${params.siteSearch}`;
  const excludes = Array.isArray(params.excludeSites)
    ? params.excludeSites
    : params.excludeSites
      ? [params.excludeSites]
      : [];
  for (const site of excludes) query += ` -site:${site}`;
  return query;
}

export function normalizeParams(input: Record<string, unknown>): SearchParams {
  const q = typeof input.q === "string" ? input.q.trim() : "";
  if (!q) throw new Error("Missing required parameter: q");
  const num = input.num !== undefined ? Number(input.num) : undefined;
  const start = input.start !== undefined ? Number(input.start) : undefined;
  const params: SearchParams = { q };
  if (num !== undefined && Number.isFinite(num) && num > 0)
    params.num = Math.min(10, Math.floor(num));
  if (start !== undefined && Number.isFinite(start) && start > 0)
    params.start = Math.floor(start);
  for (const key of [
    "cx",
    "key",
    "lr",
    "gl",
    "cr",
    "hl",
    "dateRestrict",
    "siteSearch",
    "searchType",
    "fileType",
    "filter",
    "sort",
    "exactTerms",
    "orTerms",
    "relatedTerms",
  ] as const) {
    if (typeof input[key] === "string" && input[key])
      params[key] = input[key] as never;
  }
  if (
    typeof input.safe === "string" &&
    ["active", "medium", "off"].includes(input.safe)
  )
    params.safe = input.safe as SearchParams["safe"];
  if (Array.isArray(input.excludeSites))
    params.excludeSites = input.excludeSites as string[];
  else if (typeof input.excludeSites === "string")
    params.excludeSites = input.excludeSites;
  return params;
}
