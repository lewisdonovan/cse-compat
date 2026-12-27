export interface SearchParams {
  q: string;
  num?: number;
  start?: number;
  cx?: string;
  key?: string;
  lr?: string;
  gl?: string;
  cr?: string;
  hl?: string;
  safe?: "active" | "medium" | "off";
  dateRestrict?: string;
  siteSearch?: string;
  excludeSites?: string | string[];
  searchType?: "web" | "image";
  fileType?: string;
  filter?: "0" | "1";
  sort?: string;
  exactTerms?: string;
  orTerms?: string;
  relatedTerms?: string;
  [key: string]: unknown;
}

export interface SearchRequestQuery {
  searchTerms: string[];
  count: number;
  startIndex: number;
  title?: string;
  titleType?: string;
}

export interface SearchQueries {
  request: SearchRequestQuery[];
  nextPage?: SearchRequestQuery[];
  previousPage?: SearchRequestQuery[];
}

export interface SearchInformation {
  searchTime: number;
  formattedSearchTime: string;
  totalResults: string;
  formattedTotalResults: string;
}

export interface PagemapEntry {
  cse_image?: Array<{ src?: string; width?: number; height?: number }>;
  cse_thumbnail?: Array<{
    src?: string;
    width?: string;
    height?: string;
    widthString?: string;
    heightString?: string;
  }>;
  metatags?: Array<Record<string, string[]>>;
  [key: string]: unknown;
}

export interface ImageProperties {
  contextUrl?: string;
  height?: number;
  width?: number;
  thumbnailUrl?: string;
  thumbnailWidth?: number;
  thumbnailHeight?: number;
  size?: string;
  type?: string;
}

export interface SearchItem {
  kind: "customsearch#result";
  title: string;
  htmlTitle?: string;
  link: string;
  displayLink: string;
  snippet: string;
  htmlSnippet?: string;
  formattedUrl?: string;
  cacheId?: string;
  pagemap?: PagemapEntry[];
  imageProperties?: ImageProperties;
  mime?: string;
  fileFormat?: string;
}

export interface CustomSearchResponse {
  kind: "customsearch#search";
  url?: { type: string; templateUrl: string };
  queries: SearchQueries;
  context?: { title?: string };
  searchInformation: SearchInformation;
  spelling?: { correctedQuery?: string; htmlCorrectedQuery?: string };
  items?: SearchItem[];
}

export type BackendName = "brave" | "searxng" | "tavily" | "serpapi" | "hasdata";

export interface BackendConfig {
  type: BackendName;
  apiKey?: string;
  baseUrl?: string;
  /** Extra headers sent with every request. */
  headers?: Record<string, string>;
}

export interface CseCompatConfig {
  /** Primary backend, or ordered fallback list. */
  backends: BackendConfig | BackendConfig[];
  /** In-memory response cache TTL in ms. Default 0 (disabled). */
  cacheTtlMs?: number;
  fetch?: typeof fetch;
  /** Default backend used when a request names a cx with no mapping. */
  cxBackends?: Record<string, BackendConfig | BackendConfig[]>;
}

export interface SearchBackend {
  readonly name: BackendName;
  search(params: SearchParams): Promise<CustomSearchResponse>;
}

export class CseCompatError extends Error {
  constructor(
    message: string,
    public readonly status = 400,
    public readonly errors: Array<{
      domain: string;
      reason: string;
      message: string;
    }> = [],
  ) {
    super(message);
    this.name = "CseCompatError";
  }
}

export class BackendError extends CseCompatError {
  constructor(
    backend: string,
    message: string,
    public override readonly status = 502,
  ) {
    super(message, status);
    this.name = "BackendError";
    void backend;
  }
}
