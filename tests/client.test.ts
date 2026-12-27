import { describe, it, expect } from "vitest";
import { CseCompat } from "../src/client.js";
import { configFromEnv, createBackend } from "../src/backends/index.js";
import { fixture, stubFetch } from "./helpers.js";
import {
  parseDateRestrict,
  normalizeParams,
  displayLink,
  toGoogleTbs,
} from "../src/normalize.js";

describe("CseCompat", () => {
  it("falls back to the next backend on failure", async () => {
    const fallback = stubFetch(fixture("tavily.json"));
    const fetchFn = ((input: string | URL | Request) =>
      String(input).includes("brave")
        ? Promise.resolve(new Response("{}", { status: 500 }))
        : fallback(input)) as typeof fetch;
    const client = new CseCompat({
      backends: [
        { type: "brave", apiKey: "fake" },
        { type: "tavily", apiKey: "fake" },
      ],
      fetch: fetchFn,
    });
    const res = await client.search({ q: "hello" });
    expect(res.items?.[0]?.title).toBe("Tavily result");
  });
  it("uses cache when configured", async () => {
    let calls = 0;
    const counting = (async () => {
      calls++;
      return new Response(JSON.stringify(fixture("tavily.json")), {
        status: 200,
      });
    }) as typeof fetch;
    const client = new CseCompat({
      backends: [{ type: "tavily", apiKey: "fake" }],
      fetch: counting,
      cacheTtlMs: 60_000,
    });
    await client.search({ q: "cached" });
    await client.search({ q: "cached" });
    expect(calls).toBe(1);
  });
  it("throws when all backends fail and when no backends configured", async () => {
    const client = new CseCompat({
      backends: [{ type: "brave", apiKey: "fake" }],
      fetch: stubFetch({}, 500),
    });
    await expect(client.search({ q: "x" })).rejects.toThrow(
      "All backends failed",
    );
    expect(() => new CseCompat({ backends: [] })).toThrow(
      "at least one backend",
    );
  });
  it("rejects empty q and caps num", async () => {
    await expect(
      new CseCompat({
        backends: [{ type: "tavily", apiKey: "f" }],
        fetch: stubFetch({}),
      }).search({ q: "  " }),
    ).rejects.toThrow("Missing required");
    expect(normalizeParams({ q: "x", num: 99 }).num).toBe(10);
  });
  it("fromEnv builds from env and rejects empty env", () => {
    expect(
      configFromEnv({
        BRAVE_API_KEY: "k",
        SERPAPI_API_KEY: "s",
        HASDATA_API_KEY: "h",
        SEARXNG_URL: "https://s",
      }),
    ).toHaveLength(4);
    expect(() => CseCompat.fromEnv({})).toThrow("No backends");
    expect(createBackend({ type: "brave", apiKey: "k" }).name).toBe("brave");
    expect(createBackend({ type: "serpapi", apiKey: "k" }).name).toBe(
      "serpapi",
    );
    expect(createBackend({ type: "hasdata", apiKey: "k" }).name).toBe(
      "hasdata",
    );
  });
  it("helpers", () => {
    expect(displayLink("https://www.example.com/a")).toBe("example.com");
    expect(parseDateRestrict("d1")?.kind).toBe("day");
    expect(parseDateRestrict("d30")?.kind).toBe("range");
    expect(parseDateRestrict("bogus")).toBeUndefined();
    expect(toGoogleTbs("d1")).toBe("qdr:d");
    expect(toGoogleTbs("d7")).toBe("qdr:w");
    expect(toGoogleTbs("m1")).toBe("qdr:m");
    expect(toGoogleTbs("y1")).toBe("qdr:y");
    expect(toGoogleTbs("d30")).toMatch(/^cdr:1,cd_min:\d+\/\d+\/\d{4},cd_max:\d+\/\d+\/\d{4}$/);
    expect(toGoogleTbs("bogus")).toBeUndefined();
  });
});
