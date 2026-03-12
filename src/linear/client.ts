import { LinearClient } from "@linear/sdk";
import { env, getLinearApiKey, requireLinearApiKey } from "../config.js";

let cached: LinearClient | null = null;

export function getLinearClient(): LinearClient {
  if (cached) return cached;
  requireLinearApiKey();
  const options: Record<string, unknown> = { apiKey: getLinearApiKey() };
  if (env.LINEAR_API_URL) options.apiUrl = env.LINEAR_API_URL;
  cached = new LinearClient(options as { apiKey: string });
  return cached;
}
