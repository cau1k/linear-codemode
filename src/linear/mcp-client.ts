import { env, getLinearApiKey, requireLinearApiKey } from "../config.js";

const DEFAULT_MCP_URL = "https://mcp.linear.app/mcp";

interface JsonRpcResponse<T> {
  jsonrpc?: string;
  id?: unknown;
  result?: T;
  error?: { code: number; message: string };
}

interface InitializeResult {
  protocolVersion: string;
  capabilities?: Record<string, unknown>;
  serverInfo?: Record<string, unknown>;
}

export class LinearMcpClient {
  #sessionId: string | null = null;
  #mcpUrl: string;

  constructor() {
    this.#mcpUrl = env.LINEAR_MCP_URL || DEFAULT_MCP_URL;
  }

  async initialize(): Promise<void> {
    requireLinearApiKey();
    const response = await fetch(this.#mcpUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json, text/event-stream",
        Authorization: `Bearer ${getLinearApiKey()}`
      },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 1,
        method: "initialize",
        params: {
          protocolVersion: "2024-11-05",
          clientInfo: { name: "linear-codemode", version: "0.1.0" },
          capabilities: { tools: {}, resources: {}, prompts: {} }
        }
      })
    });

    const sessionId = response.headers.get("mcp-session-id");
    if (!sessionId) {
      const payload = await response.text();
      throw new Error(`Linear MCP initialize failed: ${payload}`);
    }

    const data = await parseMcpResponse<InitializeResult>(response);
    if (data.error) {
      throw new Error(data.error.message);
    }

    this.#sessionId = sessionId;
  }

  async request<T>(method: string, params?: Record<string, unknown>) {
    if (!this.#sessionId) {
      await this.initialize();
    }

    const response = await fetch(this.#mcpUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json, text/event-stream",
        Authorization: `Bearer ${getLinearApiKey()}`,
        "Mcp-Session-Id": this.#sessionId as string
      },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 1,
        method,
        params: params ?? {}
      })
    });

    const data = await parseMcpResponse<T>(response);

    if (data.error?.message?.includes("Session not found")) {
      this.#sessionId = null;
      return this.request<T>(method, params);
    }

    if (data.error) {
      throw new Error(data.error.message);
    }

    return data.result as T;
  }
}

async function parseMcpResponse<T>(response: Response): Promise<JsonRpcResponse<T>> {
  const text = await response.text();

  if (!text) {
    return { error: { code: -32000, message: "Empty MCP response" } };
  }

  if (text.includes("\n")) {
    const lines = text.split("\n");
    const dataLines = lines
      .map((line) => line.trim())
      .filter((line) => line.startsWith("data:"))
      .map((line) => line.replace(/^data:\s*/, ""))
      .filter(Boolean);

    if (dataLines.length) {
      const last = dataLines[dataLines.length - 1];
      return JSON.parse(last) as JsonRpcResponse<T>;
    }
  }

  return JSON.parse(text) as JsonRpcResponse<T>;
}
