export const env = {
  LINEAR_API_KEY: process.env.LINEAR_API_KEY ?? "",
  LINEAR_CODEMODE_API_KEY: process.env.LINEAR_CODEMODE_API_KEY ?? "",
  LINEAR_API_URL: process.env.LINEAR_API_URL ?? "",
  LINEAR_MCP_URL: process.env.LINEAR_MCP_URL ?? "",
  CODEMODE_DESCRIPTION_MODE:
    process.env.CODEMODE_DESCRIPTION_MODE === "full" ? "full" : "compact",
  CODEMODE_SCHEMA_MAX_DEPTH: Number(process.env.CODEMODE_SCHEMA_MAX_DEPTH ?? 2),
  PORT: Number(process.env.PORT ?? 3000),
  EXECUTION_TIMEOUT_MS: Number(process.env.EXECUTION_TIMEOUT_MS ?? 30000)
};

export function getLinearApiKey() {
  return env.LINEAR_CODEMODE_API_KEY || env.LINEAR_API_KEY;
}

export function requireLinearApiKey() {
  if (!getLinearApiKey()) {
    throw new Error(
      "Missing LINEAR_CODEMODE_API_KEY or LINEAR_API_KEY. Run the sz alias or export it."
    );
  }
}
