import { serve } from "@hono/node-server";
import { Hono } from "hono";
import { env, requireLinearApiKey } from "./config.js";
import { buildCodemode } from "./codemode/build.js";
import { buildExecuteDescription } from "./codemode/description.js";

const app = new Hono();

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

app.get("/health", (c) => c.json({ status: "ok" }));

app.get("/tools", async (c) => {
  const { tools } = await getCodemodeState();
  const toolNames = Object.keys(tools);
  return c.json({ tools: toolNames });
});

app.post("/mcp", async (c) => {
  const body = await c.req.json<{
    jsonrpc?: string;
    id?: unknown;
    method?: string;
    params?: Record<string, unknown>;
  }>();

  const { id, method, params } = body ?? {};

  if (method === "initialize") {
    return c.json(
      jsonRpcResult(id, {
        protocolVersion: "2024-11-05",
        capabilities: { tools: {} },
        serverInfo: { name: "linear-codemode", version: "0.1.0" }
      })
    );
  }

  if (method === "tools/list") {
    const { codemode, rawTools } = await getCodemodeState();
    const executeTool = buildExecuteTool({
      description: codemode.description,
      rawTools
    });
    return c.json(jsonRpcResult(id, { tools: [executeTool] }));
  }

  if (method === "tools/call") {
    const name = params?.name;
    if (name !== "execute") {
      return c.json(jsonRpcError(id, -32601, "Tool not found"), 404);
    }
    const args = params?.arguments as { code?: string } | undefined;
    if (!args?.code) {
      return c.json(jsonRpcError(id, -32602, "Missing code"), 400);
    }

    try {
      requireLinearApiKey();
      const { codemode } = await getCodemodeState();
      const result = await codemode.execute({ code: args.code });
      return c.json(jsonRpcResult(id, result));
    } catch (err) {
      return c.json(
        jsonRpcError(
          id,
          -32000,
          err instanceof Error ? err.message : String(err)
        ),
        500
      );
    }
  }

  return c.json(jsonRpcError(id, -32601, "Method not found"), 404);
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
