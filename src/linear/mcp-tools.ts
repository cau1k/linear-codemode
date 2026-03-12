import { jsonSchema } from "ai";
import { LinearMcpClient } from "./mcp-client.js";

interface McpToolDescriptor {
  name: string;
  description?: string;
  inputSchema?: Record<string, unknown>;
}

interface McpToolsListResult {
  tools: McpToolDescriptor[];
}

const client = new LinearMcpClient();

export async function loadMcpToolDescriptors() {
  const result = await client.request<McpToolsListResult>("tools/list", {});
  const toolDescriptors: Record<string, Record<string, unknown>> = {};

  for (const tool of result.tools) {
    toolDescriptors[tool.name] = {
      description: tool.description ?? "",
      inputSchema: jsonSchema(
        tool.inputSchema ?? {
          type: "object",
          additionalProperties: true
        }
      ),
      execute: async (args: unknown) => {
        const toolResult = await client.request<unknown>("tools/call", {
          name: tool.name,
          arguments: args ?? {}
        });
        return toolResult;
      }
    };
  }

  return toolDescriptors;
}
