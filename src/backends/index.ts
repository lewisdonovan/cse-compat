import { BraveBackend } from "./brave.js";
import { SearxngBackend } from "./searxng.js";
import { TavilyBackend } from "./tavily.js";
import type { BackendConfig, SearchBackend } from "../types.js";

export { BraveBackend, SearxngBackend, TavilyBackend };

export function createBackend(
  config: BackendConfig,
  fetchFn?: typeof fetch,
): SearchBackend {
  switch (config.type) {
    case "brave":
      return new BraveBackend(config, fetchFn);
    case "searxng":
      return new SearxngBackend(config, fetchFn);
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
  const order = (env.CSE_BACKENDS ?? "brave,searxng,tavily")
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
  const found: BackendConfig[] = [];
  for (const name of order) {
    if (name === "brave" && env.BRAVE_API_KEY)
      found.push({ type: "brave", apiKey: env.BRAVE_API_KEY });
    else if (name === "searxng" && env.SEARXNG_URL)
      found.push({ type: "searxng", baseUrl: env.SEARXNG_URL });
    else if (name === "tavily" && env.TAVILY_API_KEY)
      found.push({ type: "tavily", apiKey: env.TAVILY_API_KEY });
  }
  return found;
}
