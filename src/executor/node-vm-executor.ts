import type { ExecuteResult, Executor } from "@cloudflare/codemode";
import vm from "node:vm";

export interface NodeVmExecutorOptions {
  timeoutMs?: number;
}

export class NodeVmExecutor implements Executor {
  #timeoutMs: number;

  constructor(options: NodeVmExecutorOptions = {}) {
    this.#timeoutMs = options.timeoutMs ?? 30_000;
  }

  async execute(
    code: string,
    fns: Record<string, (...args: unknown[]) => Promise<unknown>>
  ): Promise<ExecuteResult> {
    const logs: string[] = [];

    const codemode = new Proxy(
      {},
      {
        get: (_, toolName) => async (args: unknown) => {
          const fn = fns[String(toolName)];
          if (!fn) {
            throw new Error(`Tool "${String(toolName)}" not found`);
          }
          return fn(args);
        }
      }
    ) as Record<string, (args: unknown) => Promise<unknown>>;

    const sandbox = {
      codemode,
      console: {
        log: (...args: unknown[]) => logs.push(args.map(String).join(" ")),
        warn: (...args: unknown[]) =>
          logs.push(`[warn] ${args.map(String).join(" ")}`),
        error: (...args: unknown[]) =>
          logs.push(`[error] ${args.map(String).join(" ")}`)
      },
      setTimeout: globalThis.setTimeout,
      clearTimeout: globalThis.clearTimeout
    };

    const context = vm.createContext(sandbox);

    try {
      const script = new vm.Script(`(${code})()`, {
        filename: "codemode-exec.js"
      });
      const result = await script.runInContext(context, {
        timeout: this.#timeoutMs
      });
      return { result, logs };
    } catch (err) {
      return {
        result: undefined,
        error: err instanceof Error ? err.message : String(err),
        logs
      };
    }
  }
}
