import { describe, it, expect } from "vitest";
import { buildResponse, formatNumber } from "../src/normalize.js";
describe("normalize", () => {
  it("omits items when empty and formats totals", () => {
    const res = buildResponse({ q: "x" }, [], 0, 10);
    expect(res.items).toBeUndefined();
    expect(res.searchInformation.formattedTotalResults).toBe("0");
    expect(formatNumber(1234567)).toBe("1,234,567");
  });
});
