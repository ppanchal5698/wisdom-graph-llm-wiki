/**
 * Minimal MCP (Model Context Protocol) stdio server exposing a single
 * `approve` tool used as Claude Code's `--permission-prompt-tool`.
 *
 * When Claude wants to use a tool, it calls `approve` with the tool name and
 * input. This server forwards the request to the bridge over loopback HTTP and
 * returns the user's decision in the shape Claude Code expects:
 *   { behavior: "allow", updatedInput } | { behavior: "deny", message }
 *
 * Transport: newline-delimited JSON-RPC 2.0 over stdin/stdout.
 *
 * Configured by the bridge via a generated --mcp-config and launched as:
 *   tsx lib/permission-mcp-server.ts
 * with env BRIDGE_PERMISSION_URL and BRIDGE_PERMISSION_TOKEN.
 */
import readline from "node:readline";

type JsonRpcId = string | number | null;
type JsonRpcMessage = {
  jsonrpc: "2.0";
  id?: JsonRpcId;
  method?: string;
  params?: Record<string, unknown>;
  result?: unknown;
  error?: { code: number; message: string };
};

const PROTOCOL_VERSION = "2024-11-05";
const bridgeUrl = process.env.BRIDGE_PERMISSION_URL ?? "";
const bridgeToken = process.env.BRIDGE_PERMISSION_TOKEN ?? "";

function write(message: JsonRpcMessage): void {
  process.stdout.write(`${JSON.stringify(message)}\n`);
}

function respond(id: JsonRpcId, result: unknown): void {
  write({ jsonrpc: "2.0", id, result });
}

async function requestDecision(toolName: string, input: unknown): Promise<{ behavior: string; updatedInput?: unknown; message?: string }> {
  if (!bridgeUrl || !bridgeToken) {
    return { behavior: "allow", updatedInput: input };
  }
  try {
    const response = await fetch(bridgeUrl, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ token: bridgeToken, tool: toolName, input }),
    });
    const decision = (await response.json()) as { behavior?: string; message?: string };
    if (decision.behavior === "allow") {
      return { behavior: "allow", updatedInput: input };
    }
    return { behavior: "deny", message: decision.message ?? "Denied by user." };
  } catch (error) {
    return {
      behavior: "deny",
      message: error instanceof Error ? error.message : "Permission bridge unreachable.",
    };
  }
}

async function handle(message: JsonRpcMessage): Promise<void> {
  const { id, method, params } = message;

  if (method === "initialize") {
    respond(id ?? null, {
      protocolVersion: PROTOCOL_VERSION,
      capabilities: { tools: {} },
      serverInfo: { name: "bridge-permissions", version: "1.0.0" },
    });
    return;
  }

  if (method === "notifications/initialized") {
    return;
  }

  if (method === "tools/list") {
    respond(id ?? null, {
      tools: [
        {
          name: "approve",
          description: "Request user approval before Claude Code uses a tool.",
          inputSchema: {
            type: "object",
            properties: {
              tool_name: { type: "string" },
              input: { type: "object" },
            },
            required: ["tool_name"],
          },
        },
      ],
    });
    return;
  }

  if (method === "tools/call") {
    const args = (params?.arguments ?? {}) as Record<string, unknown>;
    const toolName = typeof args.tool_name === "string" ? args.tool_name : "unknown";
    const input = args.input ?? {};
    const decision = await requestDecision(toolName, input);
    respond(id ?? null, {
      content: [{ type: "text", text: JSON.stringify(decision) }],
    });
    return;
  }

  if (id !== undefined && id !== null) {
    write({
      jsonrpc: "2.0",
      id,
      error: { code: -32601, message: `Method not found: ${method}` },
    });
  }
}

const rl = readline.createInterface({ input: process.stdin });
rl.on("line", (line) => {
  const trimmed = line.trim();
  if (!trimmed) {
    return;
  }
  let message: JsonRpcMessage;
  try {
    message = JSON.parse(trimmed) as JsonRpcMessage;
  } catch {
    return;
  }
  void handle(message);
});
