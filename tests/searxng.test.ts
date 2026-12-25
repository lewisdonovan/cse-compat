import { describe, it, expect } from "vitest";
import { SearxngBackend } from "../src/backends/searxng.js";
import { fixture, stubFetch } from "./helpers.js";

describe("SearxngBackend", () => {
  it("maps results and paging", async () => {
    const calls: Array<{ url: string; init?: RequestInit }> = [];
    const b = new SearxngBackend(
      { type: "searxng", baseUrl: "https://searx.example/" },
      stubFetch(fixture("searxng.json"), 200, calls),
    );
    const res = await b.search({
      q: "test",
      num: 1,
      start: 2,
      safe: "active",
      dateRestrict: "m1",
    });
    expect(res.items).toHaveLength(1);
    expect(res.items?.[0]?.title).toBe("Second");
    expect(res.searchInformation.totalResults).toBe("987654");
    expect(new URL(calls[0]!.url).searchParams.get("pageno")).toBe("1");
    expect(new URL(calls[0]!.url).searchParams.get("safesearch")).toBe("2");
    expect(new URL(calls[0]!.url).searchParams.get("time_range")).toBe("month");
  });
  it("maps images", async () => {
    const b = new SearxngBackend(
      { type: "searxng", baseUrl: "https://searx.example" },
      stubFetch(fixture("searxng-images.json")),
    );
    const res = await b.search({ q: "cat", searchType: "image" });
    expect(res.items?.[0]?.imageProperties?.thumbnailUrl).toBe(
      "https://example.com/thumb.jpg",
    );
  });
  it("requires baseUrl", () => {
    expect(() => new SearxngBackend({ type: "searxng" })).toThrow("baseUrl");
  });
});
