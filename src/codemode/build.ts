import { createCodeTool } from "@cloudflare/codemode/ai";
import { env } from "../config.js";
import { NodeVmExecutor } from "../executor/node-vm-executor.js";
import { loadMcpToolDescriptors } from "../linear/mcp-tools.js";

export async function buildCodemode() {
  const { toolDescriptors, rawTools } = await loadMcpToolDescriptors();
  const executor = new NodeVmExecutor({
    timeoutMs: env.EXECUTION_TIMEOUT_MS
  });
  const codemode = createCodeTool({ tools: toolDescriptors, executor });
  return { tools: toolDescriptors, rawTools, codemode };
}
