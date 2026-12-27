import { configFromEnv } from "./backends/index.js";
import { CseCompat } from "./client.js";
import { startServer } from "./server.js";

function flag(argv: string[], name: string): string | undefined {
  const i = argv.indexOf(name);
  return i >= 0 ? argv[i + 1] : undefined;
}

import type { BackendConfig, BackendName } from "./types.js";
function backendConfigs(argv: string[]): BackendConfig[] {
  const type = flag(argv, "--backend") ?? process.env.CSE_BACKEND;
  if (type)
    return [
      {
        type: type as BackendName,
        apiKey:
          type === "brave"
            ? process.env.BRAVE_API_KEY
            : type === "serpapi"
              ? process.env.SERPAPI_API_KEY
              : type === "hasdata"
                ? process.env.HASDATA_API_KEY
                : type === "tavily"
                  ? process.env.TAVILY_API_KEY
                  : undefined,
        baseUrl: type === "searxng" ? process.env.SEARXNG_URL : undefined,
      },
    ];
  return configFromEnv();
}
function buildClient(argv: string[]): CseCompat {
  const backends = backendConfigs(argv);
  if (!backends.length)
    throw new Error(
      "No backend configured. Set BRAVE_API_KEY, SERPAPI_API_KEY, HASDATA_API_KEY, SEARXNG_URL or TAVILY_API_KEY, or pass --backend.",
    );
  const ttl = Number(
    flag(argv, "--cache-ttl-ms") ?? process.env.CSE_CACHE_TTL_MS ?? 0,
  );
  return new CseCompat({
    backends,
    cacheTtlMs: Number.isFinite(ttl) ? ttl : 0,
  });
}

async function main(): Promise<void> {
  const [cmd, ...argv] = process.argv.slice(2);
  if (cmd === "serve") {
    const backends = backendConfigs(argv);
    if (!backends.length)
      throw new Error(
        "No backend configured. Set BRAVE_API_KEY, SERPAPI_API_KEY, HASDATA_API_KEY, SEARXNG_URL or TAVILY_API_KEY.",
      );
    const { url } = await startServer({
      backends,
      port: Number(flag(argv, "--port") ?? process.env.PORT ?? 3000),
      host: flag(argv, "--host") ?? process.env.HOST ?? "127.0.0.1",
      cacheTtlMs: Number(flag(argv, "--cache-ttl-ms") ?? 300_000),
    });
    console.log(`cse-compat listening at ${url}`);
    return;
  }
  if (cmd === "search") {
    const q = argv.find((a) => !a.startsWith("--")) ?? flag(argv, "--q");
    if (!q) {
      console.error(
        "Usage: cse-compat search <query> [--num 10] [--start 1] [--backend brave|serpapi|hasdata|searxng|tavily]",
      );
      process.exit(2);
    }
    const num = flag(argv, "--num");
    const start = flag(argv, "--start");
    const result = await buildClient(argv).search({
      q,
      num: num ? Number(num) : undefined,
      start: start ? Number(start) : undefined,
      searchType: flag(argv, "--search-type") as "web" | "image" | undefined,
    });
    console.log(JSON.stringify(result, null, 2));
    return;
  }
  console.error("Usage: cse-compat <serve|search> ...");
  process.exit(2);
}

main().catch((err: unknown) => {
  console.error(err instanceof Error ? err.message : String(err));
  process.exit(1);
});
