import { createCodeTool } from "@cloudflare/codemode/ai";
import { env } from "../config.js";
import { NodeVmExecutor } from "../executor/node-vm-executor.js";
import { createLinearTools } from "../linear/tools.js";

export function buildCodemode() {
  const tools = createLinearTools();
  const executor = new NodeVmExecutor({
    timeoutMs: env.EXECUTION_TIMEOUT_MS
  });
  const codemode = createCodeTool({ tools, executor });
  return { tools, codemode };
}
