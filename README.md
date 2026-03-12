# linear-codemode

Codemode-compatible MCP server for Linear. Exposes a single `execute` tool that runs JavaScript in a sandbox with access to Linear MCP tools.

## Quick start

```sh
bun install
bun x tsx src/server.ts
```

Server: `http://localhost:3000/mcp`

## Config

- `LINEAR_CODEMODE_API_KEY` (preferred) Linear API key for codemode.
- `LINEAR_API_KEY` fallback key if `LINEAR_CODEMODE_API_KEY` not set.
- `LINEAR_API_URL` optional Linear API override.
- `LINEAR_MCP_URL` optional MCP endpoint override (default `https://mcp.linear.app/mcp`).
- `CODEMODE_DESCRIPTION_MODE` `compact` (default) or `full`.
- `CODEMODE_SCHEMA_MAX_DEPTH` max schema depth for compact types (default `2`).
- `EXECUTION_TIMEOUT_MS` sandbox execution timeout (default `30000`).
- `PORT` server port (default `3000`).

## Notes

- `compact` mode trims the tool description to keep token usage low.
- Outputs are `Promise<any>` because Linear MCP does not publish output schemas.
