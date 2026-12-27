import { describe, it, expect } from "vitest";
import { SerpApiBackend } from "../src/backends/serpapi.js";
import { fixture, stubFetch } from "./helpers.js";

describe("SerpApiBackend", () => {
  it("maps web results to CSE shape", async () => {
    const calls: Array<{ url: string; init?: RequestInit }> = [];
    const backend = new SerpApiBackend(
      { type: "serpapi", apiKey: "fake-key" },
      stubFetch(fixture("serpapi-web.json"), 200, calls),
    );
    const res = await backend.search({
      q: "node search",
      num: 2,
      start: 11,
      gl: "gb",
      hl: "en",
      lr: "lang_en",
      safe: "active",
      filter: "0",
      dateRestrict: "d7",
      siteSearch: "nodejs.org",
      excludeSites: ["example.com"],
    });
    expect(res.kind).toBe("customsearch#search");
    expect(res.items).toHaveLength(2);
    expect(res.items?.[0]).toMatchObject({
      kind: "customsearch#result",
      title: "Node.js",
      link: "https://nodejs.org/",
      displayLink: "nodejs.org",
      snippet: "Node.js JavaScript runtime",
    });
    expect(res.searchInformation.totalResults).toBe("456789");
    expect(res.searchInformation.formattedTotalResults).toBe("456,789");
    expect(res.queries.nextPage?.[0].startIndex).toBe(13);
    expect(res.queries.previousPage?.[0].startIndex).toBe(9);

    const url = new URL(calls[0]!.url);
    expect(url.origin + url.pathname).toBe("https://serpapi.com/search.json");
    expect(url.searchParams.get("engine")).toBe("google");
    expect(url.searchParams.get("num")).toBe("2");
    expect(url.searchParams.get("start")).toBe("10");
    expect(url.searchParams.get("gl")).toBe("gb");
    expect(url.searchParams.get("hl")).toBe("en");
    expect(url.searchParams.get("lr")).toBe("lang_en");
    expect(url.searchParams.get("safe")).toBe("active");
    expect(url.searchParams.get("filter")).toBe("0");
    expect(url.searchParams.get("tbs")).toBe("qdr:w");
    expect(url.searchParams.get("q")).toContain("site:nodejs.org");
    expect(url.searchParams.get("q")).toContain("-site:example.com");
    expect(url.searchParams.get("api_key")).toBe("fake-key");
  });

  it("maps image results and slices pagination window", async () => {
    const calls: Array<{ url: string; init?: RequestInit }> = [];
    const backend = new SerpApiBackend(
      { type: "serpapi", apiKey: "fake-key" },
      stubFetch(fixture("serpapi-images.json"), 200, calls),
    );
    const res = await backend.search({
      q: "cat",
      searchType: "image",
      start: 2,
      num: 1,
    });
    expect(res.items).toHaveLength(1);
    expect(res.items?.[0]).toMatchObject({
      title: "Second cat photo",
      link: "https://example.org/cat-2-full.jpg",
      displayLink: "example.org",
      imageProperties: {
        contextUrl: "https://example.org/cat-2",
        thumbnailUrl: "https://example.org/cat-2-thumb.jpg",
        width: 800,
        height: 600,
      },
    });
    expect(res.items?.[0]?.pagemap?.[0]?.cse_image?.[0]?.src).toBe(
      "https://example.org/cat-2-full.jpg",
    );
    const url = new URL(calls[0]!.url);
    expect(url.searchParams.get("engine")).toBe("google_images");
    expect(url.searchParams.get("ijn")).toBe("0");
  });

  it("throws on HTTP error, API error, network error (redacted), and missing key", async () => {
    await expect(
      new SerpApiBackend(
        { type: "serpapi", apiKey: "fake" },
        stubFetch({}, 429),
      ).search({ q: "x" }),
    ).rejects.toThrow("429");

    await expect(
      new SerpApiBackend(
        { type: "serpapi", apiKey: "fake" },
        stubFetch({ error: "Invalid API key" }, 200),
      ).search({ q: "x" }),
    ).rejects.toThrow("Invalid API key");

    const failingFetch = (async () => {
      throw new Error("GET https://serpapi.com/search.json?api_key=secret-123 failed");
    }) as typeof fetch;
    await expect(
      new SerpApiBackend(
        { type: "serpapi", apiKey: "secret-123" },
        failingFetch,
      ).search({ q: "x" }),
    ).rejects.toThrow("api_key=[REDACTED]");

    expect(() => new SerpApiBackend({ type: "serpapi" })).toThrow("apiKey");
  });
});
