import { BraveBackend } from "./brave.js";
import { HasDataBackend } from "./hasdata.js";
import { SearxngBackend } from "./searxng.js";
import { SerpApiBackend } from "./serpapi.js";
import { TavilyBackend } from "./tavily.js";
import type { BackendConfig, SearchBackend } from "../types.js";

export {
  BraveBackend,
  HasDataBackend,
  SearxngBackend,
  SerpApiBackend,
  TavilyBackend,
};

export function createBackend(
  config: BackendConfig,
  fetchFn?: typeof fetch,
): SearchBackend {
  switch (config.type) {
    case "brave":
      return new BraveBackend(config, fetchFn);
    case "hasdata":
      return new HasDataBackend(config, fetchFn);
    case "searxng":
      return new SearxngBackend(config, fetchFn);
    case "serpapi":
      return new SerpApiBackend(config, fetchFn);
    case "tavily":
      return new TavilyBackend(config, fetchFn);
    default:
      throw new Error(
        `Unknown backend type: ${(config as BackendConfig).type}`,
      );
  }
}

export function createBackends(
  configs: BackendConfig | BackendConfig[],
  fetchFn?: typeof fetch,
): SearchBackend[] {
  return (Array.isArray(configs) ? configs : [configs]).map((c) =>
    createBackend(c, fetchFn),
  );
}

export function configFromEnv(
  env: NodeJS.ProcessEnv = process.env,
): BackendConfig[] {
  const order = (env.CSE_BACKENDS ?? "brave,serpapi,hasdata,searxng,tavily")
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
  const found: BackendConfig[] = [];
  for (const name of order) {
    if (name === "brave" && env.BRAVE_API_KEY)
      found.push({ type: "brave", apiKey: env.BRAVE_API_KEY });
    else if (name === "serpapi" && env.SERPAPI_API_KEY)
      found.push({ type: "serpapi", apiKey: env.SERPAPI_API_KEY });
    else if (name === "hasdata" && env.HASDATA_API_KEY)
      found.push({ type: "hasdata", apiKey: env.HASDATA_API_KEY });
    else if (name === "searxng" && env.SEARXNG_URL)
      found.push({ type: "searxng", baseUrl: env.SEARXNG_URL });
    else if (name === "tavily" && env.TAVILY_API_KEY)
      found.push({ type: "tavily", apiKey: env.TAVILY_API_KEY });
  }
  return found;
}
