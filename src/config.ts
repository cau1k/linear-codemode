export const env = {
  LINEAR_API_KEY: process.env.LINEAR_API_KEY ?? "",
  LINEAR_API_URL: process.env.LINEAR_API_URL ?? "",
  LINEAR_MCP_URL: process.env.LINEAR_MCP_URL ?? "",
  PORT: Number(process.env.PORT ?? 3000),
  EXECUTION_TIMEOUT_MS: Number(process.env.EXECUTION_TIMEOUT_MS ?? 30000)
};

export function requireLinearApiKey() {
  if (!env.LINEAR_API_KEY) {
    throw new Error("Missing LINEAR_API_KEY. Run the sz alias or export it.");
  }
}
