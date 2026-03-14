import { serve } from "@hono/node-server";
import { Hono } from "hono";
import { env, requireLinearApiKey } from "./config.js";
import { buildCodemode } from "./codemode/build.js";
import { buildExecuteDescription } from "./codemode/description.js";

const app = new Hono();
const debugMcp = process.env.DEBUG_MCP === "1";

const sessions = new Set<string>();

let codemodeStatePromise:
  | Promise<{
      codemode: Awaited<ReturnType<typeof buildCodemode>>["codemode"];
      tools: Record<string, unknown>;
      rawTools: Awaited<ReturnType<typeof buildCodemode>>["rawTools"];
    }>
  | null = null;

async function getCodemodeState() {
  if (!codemodeStatePromise) {
    codemodeStatePromise = buildCodemode();
  }
  return codemodeStatePromise;
}

function buildExecuteTool(options: {
  description: string | undefined;
  rawTools: Awaited<ReturnType<typeof buildCodemode>>["rawTools"];
}) {
  const description = buildExecuteDescription({
    rawTools: options.rawTools,
    mode: env.CODEMODE_DESCRIPTION_MODE,
    fallback: options.description,
    maxDepth: env.CODEMODE_SCHEMA_MAX_DEPTH
  });

  return {
    name: "execute",
    description,
    inputSchema: {
      type: "object",
      properties: {
        code: {
          type: "string",
          description: "Async arrow function in JavaScript"
        }
      },
      required: ["code"],
      additionalProperties: false
    }
  };
}

function jsonRpcResult(id: unknown, result: unknown) {
  return { jsonrpc: "2.0", id, result };
}

function jsonRpcError(id: unknown, code: number, message: string) {
  return { jsonrpc: "2.0", id, error: { code, message } };
}

function wantsSse(acceptHeader: string | undefined) {
  if (!acceptHeader) return false;
  if (acceptHeader.includes("application/json")) return false;
  return acceptHeader.includes("text/event-stream");
}

function ssePayload(payload: unknown) {
  return `event: message\ndata: ${JSON.stringify(payload)}\n\n`;
}

function sseResponse(
  c: Parameters<Hono["post"]>[1] extends (c: infer C) => unknown ? C : never,
  payload: unknown,
  sessionId?: string
) {
  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    start(controller) {
      controller.enqueue(encoder.encode(ssePayload(payload)));
      controller.close();
    }
  });

  const headers: Record<string, string> = {
    "Content-Type": "text/event-stream",
    "Cache-Control": "no-cache",
    Connection: "keep-alive",
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers":
      "Content-Type, Accept, Mcp-Session-Id, Mcp-Protocol-Version",
    "Access-Control-Allow-Methods": "GET, POST, DELETE, OPTIONS",
    "Access-Control-Expose-Headers": "Mcp-Session-Id",
    "Mcp-Protocol-Version": "2024-11-05"
  };

  if (sessionId) {
    headers["Mcp-Session-Id"] = sessionId;
  }

  return c.body(stream, 200, headers);
}

function heartbeatStream() {
  const encoder = new TextEncoder();
  let interval: NodeJS.Timeout | null = null;

  return new ReadableStream({
    start(controller) {
      controller.enqueue(encoder.encode(": connected\n\n"));
      interval = setInterval(() => {
        controller.enqueue(encoder.encode(": ping\n\n"));
      }, 15000);
    },
    cancel() {
      if (interval) clearInterval(interval);
    }
  });
}

function jsonResponse(
  c: Parameters<Hono["post"]>[1] extends (c: infer C) => unknown ? C : never,
  payload: unknown,
  status = 200,
  sessionId?: string
) {
  const headers: Record<string, string> = {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers":
      "Content-Type, Accept, Mcp-Session-Id, Mcp-Protocol-Version",
    "Access-Control-Allow-Methods": "GET, POST, DELETE, OPTIONS",
    "Access-Control-Expose-Headers": "Mcp-Session-Id",
    "Mcp-Protocol-Version": "2024-11-05"
  };
  if (sessionId) {
    headers["Mcp-Session-Id"] = sessionId;
  }
  return c.json(payload, status, headers);
}

function readSessionId(c: Parameters<Hono["post"]>[1] extends (c: infer C) => unknown ? C : never) {
  return c.req.header("Mcp-Session-Id") ?? c.req.header("mcp-session-id");
}

app.get("/health", (c) => c.json({ status: "ok" }));

app.get("/tools", async (c) => {
  const { tools } = await getCodemodeState();
  const toolNames = Object.keys(tools);
  return c.json({ tools: toolNames });
});

app.options("/mcp", (c) =>
  c.body(null, 204, {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers":
      "Content-Type, Accept, Mcp-Session-Id, Mcp-Protocol-Version",
    "Access-Control-Allow-Methods": "GET, POST, DELETE, OPTIONS",
    "Access-Control-Expose-Headers": "Mcp-Session-Id"
  })
);

app.get("/mcp", (c) => {
  const sessionId = readSessionId(c);
  if (!sessionId || !sessions.has(sessionId)) {
    return c.text("Session not found", 404);
  }

  const headers: Record<string, string> = {
    "Content-Type": "text/event-stream",
    "Cache-Control": "no-cache",
    Connection: "keep-alive",
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers":
      "Content-Type, Accept, Mcp-Session-Id, Mcp-Protocol-Version",
    "Access-Control-Allow-Methods": "GET, POST, DELETE, OPTIONS",
    "Access-Control-Expose-Headers": "Mcp-Session-Id",
    "Mcp-Protocol-Version": "2024-11-05",
    "Mcp-Session-Id": sessionId
  };

  return c.body(heartbeatStream(), 200, headers);
});

app.delete("/mcp", (c) => {
  const sessionId = readSessionId(c);
  if (sessionId) sessions.delete(sessionId);
  return c.body(null, 204);
});

app.post("/mcp", async (c) => {
  const body = await c.req.json<{
    jsonrpc?: string;
    id?: unknown;
    method?: string;
    params?: Record<string, unknown>;
  }>();

  const { id, method, params } = body ?? {};
  const accept = c.req.header("Accept");
  const useSse = wantsSse(accept);

  if (debugMcp) {
    console.log(
      JSON.stringify({
        event: "mcp.request",
        method,
        accept,
        useSse,
        session: readSessionId(c)
      })
    );
  }

  if (method === "initialize") {
    if (readSessionId(c)) {
      const payload = jsonRpcError(
        id,
        -32600,
        "Invalid Request: Initialization requests must not include a sessionId"
      );
      return useSse ? sseResponse(c, payload) : jsonResponse(c, payload, 400);
    }

    const sessionId = crypto.randomUUID();
    sessions.add(sessionId);

    const payload = jsonRpcResult(id, {
      protocolVersion: "2024-11-05",
      capabilities: { tools: {} },
      serverInfo: { name: "linear-codemode", version: "0.1.0" }
    });

    return useSse
      ? sseResponse(c, payload, sessionId)
      : jsonResponse(c, payload, 200, sessionId);
  }

  if (method === "notifications/initialized" || method === "initialized") {
    return c.body(null, 204);
  }

  const sessionId = readSessionId(c);
  if (!sessionId || !sessions.has(sessionId)) {
    const payload = jsonRpcError(id, -32001, "Session not found");
    return useSse ? sseResponse(c, payload) : jsonResponse(c, payload, 400);
  }

  if (method === "tools/list") {
    const { codemode, rawTools } = await getCodemodeState();
    const executeTool = buildExecuteTool({
      description: codemode.description,
      rawTools
    });
    const payload = jsonRpcResult(id, { tools: [executeTool] });
    return useSse ? sseResponse(c, payload) : jsonResponse(c, payload);
  }

  if (method === "tools/call") {
    const name = params?.name;
    if (name !== "execute") {
      const payload = jsonRpcError(id, -32601, "Tool not found");
      return useSse ? sseResponse(c, payload) : jsonResponse(c, payload, 404);
    }
    const args = params?.arguments as { code?: string } | undefined;
    if (!args?.code) {
      const payload = jsonRpcError(id, -32602, "Missing code");
      return useSse ? sseResponse(c, payload) : jsonResponse(c, payload, 400);
    }

    try {
      requireLinearApiKey();
      const { codemode } = await getCodemodeState();
      const result = await codemode.execute({ code: args.code });
      const payload = jsonRpcResult(id, {
        content: [
          {
            type: "text",
            text: JSON.stringify(result)
          }
        ]
      });
      return useSse ? sseResponse(c, payload) : jsonResponse(c, payload);
    } catch (err) {
      const payload = jsonRpcError(
        id,
        -32000,
        err instanceof Error ? err.message : String(err)
      );
      return useSse ? sseResponse(c, payload) : jsonResponse(c, payload, 500);
    }
  }

  const payload = jsonRpcError(id, -32601, "Method not found");
  return useSse ? sseResponse(c, payload) : jsonResponse(c, payload, 404);
});

app.post("/execute", async (c) => {
  const body = await c.req.json<{
    code?: string;
    requireAuth?: boolean;
  }>();

  if (!body?.code) {
    return c.json({ error: "Missing code" }, 400);
  }

  if (body.requireAuth !== false) {
    requireLinearApiKey();
  }

  const { codemode } = await getCodemodeState();
  const result = await codemode.execute({ code: body.code });
  return c.json(result);
});

app.get("/", (c) =>
  c.json({
    name: "linear-codemode",
    endpoints: ["GET /health", "GET /tools", "POST /execute", "POST /mcp"]
  })
);

serve({ fetch: app.fetch, port: env.PORT });

console.log(`linear-codemode listening on http://localhost:${env.PORT}`);
