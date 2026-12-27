import { describe, it, expect } from "vitest";
import { HasDataBackend } from "../src/backends/hasdata.js";
import { fixture, stubFetch } from "./helpers.js";

describe("HasDataBackend", () => {
  it("maps web results to CSE shape and sends key via x-api-key header", async () => {
    const calls: Array<{ url: string; init?: RequestInit }> = [];
    const backend = new HasDataBackend(
      { type: "hasdata", apiKey: "fake-hasdata-key" },
      stubFetch(fixture("hasdata-web.json"), 200, calls),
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
      dateRestrict: "m1",
      siteSearch: "nodejs.org",
      excludeSites: "example.com",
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
    expect(res.searchInformation.totalResults).toBe("987654");
    expect(res.searchInformation.formattedTotalResults).toBe("987,654");
    expect(res.queries.nextPage?.[0].startIndex).toBe(13);
    expect(res.queries.previousPage?.[0].startIndex).toBe(9);

    const url = new URL(calls[0]!.url);
    expect(url.origin + url.pathname).toBe(
      "https://api.hasdata.com/scrape/google/serp",
    );
    expect(url.searchParams.get("num")).toBe("2");
    expect(url.searchParams.get("start")).toBe("10");
    expect(url.searchParams.get("gl")).toBe("gb");
    expect(url.searchParams.get("hl")).toBe("en");
    expect(url.searchParams.get("lr")).toBe("lang_en");
    expect(url.searchParams.get("safe")).toBe("active");
    expect(url.searchParams.get("filter")).toBe("0");
    expect(url.searchParams.get("tbs")).toBe("qdr:m");
    expect(url.searchParams.get("q")).toContain("site:nodejs.org");
    expect(url.searchParams.get("q")).toContain("-site:example.com");
    expect(calls[0]!.url).not.toContain("fake-hasdata-key");
    expect(
      (calls[0]!.init!.headers as Record<string, string>)["x-api-key"],
    ).toBe("fake-hasdata-key");
  });

  it("maps image results and slices pagination window", async () => {
    const calls: Array<{ url: string; init?: RequestInit }> = [];
    const backend = new HasDataBackend(
      { type: "hasdata", apiKey: "fake-hasdata-key" },
      stubFetch(fixture("hasdata-images.json"), 200, calls),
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
    expect(url.origin + url.pathname).toBe(
      "https://api.hasdata.com/scrape/google/images",
    );
    expect(url.searchParams.get("ijn")).toBe("0");
  });

  it("throws on HTTP error, network error, and missing key", async () => {
    await expect(
      new HasDataBackend(
        { type: "hasdata", apiKey: "fake" },
        stubFetch({}, 429),
      ).search({ q: "x" }),
    ).rejects.toThrow("429");

    const failingFetch = (async () => {
      throw new Error("connection refused");
    }) as typeof fetch;
    await expect(
      new HasDataBackend({ type: "hasdata", apiKey: "fake" }, failingFetch).search(
        { q: "x" },
      ),
    ).rejects.toThrow("connection refused");

    expect(() => new HasDataBackend({ type: "hasdata" })).toThrow("apiKey");
  });
});
