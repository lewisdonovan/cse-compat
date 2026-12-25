import { describe, it, expect } from "vitest";
import { BraveBackend } from "../src/backends/brave.js";
import { fixture, stubFetch } from "./helpers.js";

describe("BraveBackend", () => {
  it("maps web results to CSE shape", async () => {
    const calls: Array<{ url: string; init?: RequestInit }> = [];
    const backend = new BraveBackend(
      { type: "brave", apiKey: "fake-key" },
      stubFetch(fixture("brave-web.json"), 200, calls),
    );
    const res = await backend.search({
      q: "node search",
      num: 2,
      start: 11,
      gl: "gb",
      lr: "en",
      safe: "active",
      dateRestrict: "d7",
      siteSearch: "nodejs.org",
    });
    expect(res.kind).toBe("customsearch#search");
    expect(res.items?.[0]).toMatchObject({
      title: "Node.js",
      link: "https://nodejs.org/",
      displayLink: "nodejs.org",
      snippet: "Node.js JavaScript runtime",
    });
    expect(res.searchInformation.totalResults).toBe("123456");
    expect(res.searchInformation.formattedTotalResults).toBe("123,456");
    expect(res.queries.nextPage?.[0].startIndex).toBe(13);
    expect(res.queries.previousPage?.[0].startIndex).toBe(9);
    const url = new URL(calls[0]!.url);
    expect(url.pathname).toBe("/res/v1/web/search");
    expect(url.searchParams.get("offset")).toBe("10");
    expect(url.searchParams.get("country")).toBe("GB");
    expect(url.searchParams.get("safesearch")).toBe("strict");
    expect(url.searchParams.get("freshness")).toBe("pw");
    expect(url.searchParams.get("q")).toContain("site:nodejs.org");
    expect(
      (calls[0]!.init!.headers as Record<string, string>)[
        "X-Subscription-Token"
      ],
    ).toBe("fake-key");
  });
  it("maps image results", async () => {
    const backend = new BraveBackend(
      { type: "brave", apiKey: "fake" },
      stubFetch(fixture("brave-images.json")),
    );
    const res = await backend.search({ q: "cat", searchType: "image" });
    expect(res.items?.[0]?.imageProperties?.thumbnailUrl).toBe(
      "https://example.com/thumb.jpg",
    );
    expect(res.items?.[0]?.pagemap?.[0]?.cse_image?.[0]?.src).toBe(
      "https://example.com/cat-full.jpg",
    );
  });
  it("throws on HTTP error and on missing key", async () => {
    await expect(
      new BraveBackend(
        { type: "brave", apiKey: "fake" },
        stubFetch({}, 429),
      ).search({ q: "x" }),
    ).rejects.toThrow("429");
    expect(() => new BraveBackend({ type: "brave" })).toThrow("apiKey");
  });
});
