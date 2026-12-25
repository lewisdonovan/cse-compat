import { readFileSync } from "node:fs";
import { join } from "node:path";
export function fixture(name: string): unknown {
  return JSON.parse(
    readFileSync(join(import.meta.dirname, "fixtures", name), "utf8"),
  );
}
export function stubFetch(
  body: unknown,
  status = 200,
  calls: Array<{ url: string; init?: RequestInit }> = [],
): typeof fetch {
  return (async (input: string | URL | Request, init?: RequestInit) => {
    calls.push({ url: String(input), init });
    return new Response(JSON.stringify(body), {
      status,
      headers: { "Content-Type": "application/json" },
    });
  }) as typeof fetch;
}
