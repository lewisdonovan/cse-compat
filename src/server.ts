import {
  createServer,
  type IncomingMessage,
  type Server,
  type ServerResponse,
} from "node:http";
import { CseCompat } from "./client.js";
import { CseCompatError, type CseCompatConfig } from "./types.js";

export interface ServerOptions extends CseCompatConfig {
  host?: string;
  port?: number;
}

export function parseQueryString(
  searchParams: URLSearchParams,
): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [key, value] of searchParams.entries()) {
    if (key === "excludeSites")
      out[key] = [...((out[key] as string[]) ?? []), value];
    else out[key] = value;
  }
  return out;
}

function sendJson(res: ServerResponse, status: number, body: unknown): void {
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Access-Control-Allow-Origin": "*",
  });
  res.end(JSON.stringify(body));
}

export function errorBody(err: CseCompatError): unknown {
  return {
    error: {
      code: err.status,
      message: err.message,
      errors: err.errors.length
        ? err.errors
        : [
            {
              domain: "global",
              reason: "invalidParameter",
              message: err.message,
            },
          ],
    },
  };
}

export function createServerHandler(
  client: CseCompat,
): (req: IncomingMessage, res: ServerResponse) => Promise<void> {
  return async (req, res) => {
    try {
      const url = new URL(req.url ?? "/", "http://localhost");
      if (req.method === "OPTIONS") {
        res.writeHead(204, {
          "Access-Control-Allow-Origin": "*",
          "Access-Control-Allow-Methods": "GET, OPTIONS",
          "Access-Control-Allow-Headers": "*",
        });
        res.end();
        return;
      }
      if (url.pathname === "/healthz") {
        sendJson(res, 200, { ok: true });
        return;
      }
      if (
        req.method !== "GET" ||
        (url.pathname !== "/customsearch/v1" &&
          url.pathname !== "/customsearch/v1/")
      ) {
        sendJson(res, 404, errorBody(new CseCompatError("Not found", 404)));
        return;
      }
      const params = parseQueryString(url.searchParams);
      if (typeof params.q !== "string" || !params.q.trim()) {
        sendJson(
          res,
          400,
          errorBody(new CseCompatError("Missing required parameter: q", 400)),
        );
        return;
      }
      if (
        params.searchType !== undefined &&
        params.searchType !== "web" &&
        params.searchType !== "image"
      ) {
        sendJson(
          res,
          400,
          errorBody(
            new CseCompatError("Invalid searchType. Use web or image.", 400),
          ),
        );
        return;
      }
      sendJson(res, 200, await client.search(params));
    } catch (err) {
      if (err instanceof CseCompatError)
        sendJson(res, err.status, errorBody(err));
      else
        sendJson(
          res,
          500,
          errorBody(
            new CseCompatError(
              err instanceof Error ? err.message : "Internal error",
              500,
            ),
          ),
        );
    }
  };
}

export function createCseServer(options: ServerOptions): Server {
  const client =
    options instanceof CseCompat ? options : new CseCompat(options);
  return createServer(createServerHandler(client as CseCompat));
}

export function startServer(
  options: ServerOptions,
): Promise<{ server: Server; url: string }> {
  const server = createCseServer(options);
  const port = options.port ?? Number(process.env.PORT ?? 3000);
  const host = options.host ?? process.env.HOST ?? "127.0.0.1";
  return new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(port, host, () => {
      const addr = server.address();
      const actual = typeof addr === "object" && addr ? addr.port : port;
      resolve({ server, url: `http://${host}:${actual}/customsearch/v1` });
    });
  });
}
