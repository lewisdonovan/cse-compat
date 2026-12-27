import { configFromEnv, createBackends } from "./backends/index.js";
import { normalizeParams } from "./normalize.js";
import {
  BackendError,
  CseCompatError,
  type BackendConfig,
  type CseCompatConfig,
  type CustomSearchResponse,
  type SearchParams,
} from "./types.js";

export class CseCompat {
  private readonly backends: Array<{
    config: BackendConfig;
    instances: ReturnType<typeof createBackends>;
  }>;
  private readonly cache = new Map<
    string,
    { expires: number; value: CustomSearchResponse }
  >();

  constructor(private readonly options: CseCompatConfig) {
    if (
      !options.backends ||
      (Array.isArray(options.backends) && options.backends.length === 0)
    )
      throw new Error("CseCompat requires at least one backend");
    this.backends = [];
    for (const cfg of Array.isArray(options.backends)
      ? options.backends
      : [options.backends]) {
      this.backends.push({
        config: cfg,
        instances: createBackends(cfg, options.fetch),
      });
    }
  }

  static fromEnv(
    env: NodeJS.ProcessEnv = process.env,
    fetchFn?: typeof fetch,
  ): CseCompat {
    const backends = configFromEnv(env);
    if (!backends.length)
      throw new Error(
        "No backends configured. Set BRAVE_API_KEY, SERPAPI_API_KEY, HASDATA_API_KEY, SEARXNG_URL or TAVILY_API_KEY.",
      );
    return new CseCompat({ backends, fetch: fetchFn });
  }

  async search(
    input: SearchParams | Record<string, unknown>,
  ): Promise<CustomSearchResponse> {
    const params = normalizeParams(input as Record<string, unknown>);
    const ttl = this.options.cacheTtlMs ?? 0;
    const cacheKey = JSON.stringify(params);
    if (ttl > 0) {
      const hit = this.cache.get(cacheKey);
      if (hit && hit.expires > Date.now()) return hit.value;
    }
    const chosen =
      params.cx && this.options.cxBackends?.[params.cx]
        ? createBackends(
            this.options.cxBackends[params.cx] as
              BackendConfig | BackendConfig[],
            this.options.fetch,
          )
        : this.backends.flatMap((b) => b.instances);
    const errors: string[] = [];
    for (const backend of chosen) {
      try {
        const result = await backend.search(params);
        if (ttl > 0)
          this.cache.set(cacheKey, {
            expires: Date.now() + ttl,
            value: result,
          });
        return result;
      } catch (err) {
        if (err instanceof BackendError && err.status === 400) throw err;
        errors.push(
          `${backend.name}: ${err instanceof Error ? err.message : String(err)}`,
        );
      }
    }
    throw new CseCompatError(`All backends failed: ${errors.join("; ")}`, 502);
  }
}
