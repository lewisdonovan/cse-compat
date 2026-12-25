import { describe, it, expect } from "vitest";
import { TavilyBackend } from "../src/backends/tavily.js";
import { fixture, stubFetch } from "./helpers.js";

describe("TavilyBackend", () => {
  it("posts and maps results with slicing", async () => {
    const calls: Array<{ url: string; init?: RequestInit }> = [];
    const b = new TavilyBackend(
      { type: "tavily", apiKey: "fake" },
      stubFetch(fixture("tavily.json"), 200, calls),
    );
    const res = await b.search({
      q: "node search",
      num: 1,
      start: 2,
      siteSearch: "example.com",
    });
    expect(res.items).toHaveLength(1);
    expect(res.items?.[0]?.title).toBe("Second tavily");
    expect(calls[0]!.url).toBe("https://api.tavily.com/search");
    expect(JSON.parse(String(calls[0]!.init!.body)).include_domains).toEqual([
      "example.com",
    ]);
  });
  it("rejects image search and missing key", async () => {
    await expect(
      new TavilyBackend(
        { type: "tavily", apiKey: "fake" },
        stubFetch({}),
      ).search({ q: "x", searchType: "image" }),
    ).rejects.toThrow("does not support");
    expect(() => new TavilyBackend({ type: "tavily" })).toThrow("apiKey");
  });
});
