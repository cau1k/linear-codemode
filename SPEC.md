# Linear Codemode Server Spec

## Summary
Build a Codemode-style server that exposes Linear operations as a single `codemode` tool backed by the Linear SDK, with full parity to Linear’s hosted MCP toolset. Target: local dev + deployable service, compatible with Codemode’s “write code” execution model and MCP clients via a thin adapter.

## Goals
- Codemode tool that can orchestrate multiple Linear operations in one execution.
- Full tool parity vs `https://mcp.linear.app/mcp` (tool names, inputs, outputs).
- Uses `@linear/sdk` (typed GraphQL) as primary data layer.
- Deterministic, audit-friendly logs for each execution.

## Non-goals
- Replacing Linear’s hosted MCP server.
- UI/agent app.
- Custom LLM hosting or model selection (leave to caller).

## Constraints
- LINEAR API key from env (via `sz` alias) for local testing.
- Keep tool surface stable; avoid bespoke tool names.
- Security: no outbound network from sandbox beyond tool calls.

## Architecture
- **Server**: Node/TS HTTP service.
- **Tools layer**: `@linear/sdk` wrappers, 1:1 with Linear MCP tools.
- **Codemode layer**: `createCodeTool({ tools, executor })` to expose a single AI SDK tool.
- **Executor**:
  - Local dev: Node VM sandbox executor (like Cloudflare example).
  - Future: optional Workers `DynamicWorkerExecutor`.
- **Adapter**: Optional MCP-compat wrapper that exposes Codemode tool to MCP clients as a single tool (or direct codemode endpoint).

## Tool Parity Plan
- Step 1: Authenticate to Linear MCP server and fetch tool list + schemas.
- Step 2: Map MCP tool list to Linear SDK operations.
- Step 3: Build wrappers that preserve:
  - Tool names and descriptions.
  - Input/output shapes.
  - Error semantics (GraphQL errors surfaced clearly).
- Step 4: Generate codemode type defs from tool schemas, validate against parity list.

## Interfaces
### Codemode Execute (internal)
- Input: `code` (async arrow function), `tools` (names), `context` (auth, request id).
- Output: `result`, `logs`, `error`.

### MCP Adapter (optional)
- Tool: `codemode.execute` or similar.
- Input: `{ code: string }`.
- Output: `{ result, logs }`.

## Auth + Config
- Env vars:
  - `LINEAR_API_KEY` (required for local dev).
  - `LINEAR_API_URL` (optional override).
- Optional OAuth flow for app-style auth later.

## Security
- Sandbox denies outbound `fetch` except via tool calls.
- Strict tool allowlist only.
- Size/timeout limits per execution.

## Observability
- Per-request id, tool call trace, elapsed times, LLM code capture (redacted for secrets).
- Structured JSON logs.

## Testing
- Unit tests for tool wrappers.
- Parity tests: compare tool metadata against MCP server snapshot.
- E2E: run codemode execution for multi-step workflows (create issue, comment, update, list).

## Rollout
- Phase 1: local dev + parity report.
- Phase 2: publish package + basic deploy.
- Phase 3: MCP adapter release + docs.

## Open Questions
- Preferred runtime: Node-only vs Workers dual support.
- How strict should parity be on error messages vs shapes.
- Do we expose MCP adapter or only Codemode API.
