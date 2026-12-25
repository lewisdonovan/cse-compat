import { describe, it, expect, afterEach } from "vitest";
import { startServer } from "../src/server.js";
import { fixture, stubFetch } from "./helpers.js";
let server: Awaited<ReturnType<typeof startServer>>["server"] | undefined;
afterEach(async () => {
  await new Promise<void>((r) => server?.close(() => r()));
  server = undefined;
});
function portOf(s: Awaited<ReturnType<typeof startServer>>): number {
  return (s.server.address() as { port: number }).port;
}
describe("server", () => {
  it("answers /customsearch/v1 like Google", async () => {
    const started = await startServer({
      backends: [{ type: "tavily", apiKey: "fake" }],
      fetch: stubFetch(fixture("tavily.json")),
      port: 0,
      host: "127.0.0.1",
    });
    server = started.server;
    const res = await fetch(`${started.url}?q=node&num=1`);
    expect(res.status).toBe(200);
    const body = (await res.json()) as {
      kind: string;
      items: Array<{ title: string }>;
    };
    expect(body.kind).toBe("customsearch#search");
    expect(body.items[0]?.title).toBe("Tavily result");
    expect(
      (await fetch(`http://127.0.0.1:${portOf(started)}/healthz`)).status,
    ).toBe(200);
  });
  it("rejects missing q and unknown paths", async () => {
    const started = await startServer({
      backends: [{ type: "tavily", apiKey: "fake" }],
      fetch: stubFetch({}),
      port: 0,
      host: "127.0.0.1",
    });
    server = started.server;
    expect((await fetch(started.url)).status).toBe(400);
    expect(
      (await fetch(`http://127.0.0.1:${portOf(started)}/nope`)).status,
    ).toBe(404);
  });
});
