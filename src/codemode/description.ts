export interface McpToolDescriptor {
  name: string;
  description?: string;
  inputSchema?: Record<string, unknown>;
}

export function buildExecuteDescription(options: {
  rawTools: McpToolDescriptor[];
  mode: "compact" | "full";
  fallback?: string;
  maxDepth: number;
}) {
  if (options.mode === "full" && options.fallback) {
    return options.fallback;
  }

  return buildCompactDescription(options.rawTools, options.maxDepth);
}

function buildCompactDescription(rawTools: McpToolDescriptor[], maxDepth: number) {
  const lines: string[] = [
    "Execute JavaScript code to interact with Linear.",
    "",
    "Available:",
    "declare const codemode: {"
  ];

  for (const tool of rawTools) {
    const name = sanitizeToolName(tool.name);
    const input = schemaToInlineTs(tool.inputSchema, maxDepth);
    lines.push(`  ${name}: (input: ${input}) => Promise<any>;`);
  }

  lines.push("}");
  lines.push("");
  lines.push(
    "Write an async arrow function in JavaScript that returns the result."
  );
  lines.push(
    "Do NOT use TypeScript syntax — no type annotations, interfaces, or generics."
  );
  lines.push(
    "Do NOT define named functions then call them — just write the arrow function body directly."
  );
  lines.push(
    "Example: async () => { const r = await codemode.list_issues({ limit: 5 }); return r; }"
  );

  return lines.join("\n");
}

function schemaToInlineTs(
  schema: Record<string, unknown> | undefined,
  maxDepth: number,
  depth = 0
): string {
  if (!schema || depth > maxDepth) return "unknown";

  const s = schema as {
    type?: string | string[];
    enum?: Array<string | number | boolean | null>;
    oneOf?: Record<string, unknown>[];
    anyOf?: Record<string, unknown>[];
    items?: Record<string, unknown>;
    properties?: Record<string, Record<string, unknown>>;
    required?: string[];
    additionalProperties?: boolean | Record<string, unknown>;
  };

  if (s.enum && s.enum.length) {
    return s.enum.map((value) => literal(value)).join(" | ");
  }

  if (s.oneOf && s.oneOf.length) {
    return s.oneOf
      .map((entry) => schemaToInlineTs(entry, maxDepth, depth + 1))
      .join(" | ");
  }

  if (s.anyOf && s.anyOf.length) {
    return s.anyOf
      .map((entry) => schemaToInlineTs(entry, maxDepth, depth + 1))
      .join(" | ");
  }

  const type = Array.isArray(s.type) ? s.type[0] : s.type;

  switch (type) {
    case "string":
      return "string";
    case "number":
    case "integer":
      return "number";
    case "boolean":
      return "boolean";
    case "array": {
      const itemType = schemaToInlineTs(s.items, maxDepth, depth + 1);
      return `${itemType}[]`;
    }
    case "object": {
      const props = s.properties ?? {};
      const required = new Set(s.required ?? []);
      const entries = Object.entries(props).map(([key, value]) => {
        const safeKey = safeProp(key);
        const optional = required.has(key) ? "" : "?";
        const valueType = schemaToInlineTs(value, maxDepth, depth + 1);
        return `${safeKey}${optional}: ${valueType};`;
      });

      if (entries.length) {
        return `{ ${entries.join(" ")} }`;
      }

      if (s.additionalProperties && typeof s.additionalProperties === "object") {
        const valueType = schemaToInlineTs(
          s.additionalProperties,
          maxDepth,
          depth + 1
        );
        return `Record<string, ${valueType}>`;
      }

      return "Record<string, unknown>";
    }
    default:
      return "unknown";
  }
}

function literal(value: string | number | boolean | null) {
  if (value === null) return "null";
  if (typeof value === "string") return JSON.stringify(value);
  return String(value);
}

function safeProp(key: string) {
  if (/^[A-Za-z_$][A-Za-z0-9_$]*$/.test(key)) {
    return key;
  }
  return JSON.stringify(key);
}

const JS_RESERVED = new Set([
  "abstract",
  "arguments",
  "await",
  "boolean",
  "break",
  "byte",
  "case",
  "catch",
  "char",
  "class",
  "const",
  "continue",
  "debugger",
  "default",
  "delete",
  "do",
  "double",
  "else",
  "enum",
  "eval",
  "export",
  "extends",
  "false",
  "final",
  "finally",
  "float",
  "for",
  "function",
  "goto",
  "if",
  "implements",
  "import",
  "in",
  "instanceof",
  "int",
  "interface",
  "let",
  "long",
  "native",
  "new",
  "null",
  "package",
  "private",
  "protected",
  "public",
  "return",
  "short",
  "static",
  "super",
  "switch",
  "synchronized",
  "this",
  "throw",
  "throws",
  "transient",
  "true",
  "try",
  "typeof",
  "undefined",
  "var",
  "void",
  "volatile",
  "while",
  "with",
  "yield"
]);

function sanitizeToolName(name: string): string {
  if (!name) return "_";

  let sanitized = name.replace(/[-.\s]/g, "_");
  sanitized = sanitized.replace(/[^a-zA-Z0-9_$]/g, "");

  if (!sanitized) return "_";
  if (/^[0-9]/.test(sanitized)) {
    sanitized = "_" + sanitized;
  }
  if (JS_RESERVED.has(sanitized)) {
    sanitized = sanitized + "_";
  }

  return sanitized;
}
