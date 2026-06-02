/**
 * Correlates Claude Code permission-prompt requests (arriving over a loopback
 * HTTP call from the MCP permission server) with the originating WebSocket
 * session, so the UI can approve or deny each tool use.
 */

export type PermissionDecision = {
  behavior: "allow" | "deny";
  message?: string;
};

export type PermissionRequest = {
  tool: string;
  input: unknown;
};

export type PermissionHandler = (request: PermissionRequest) => Promise<PermissionDecision>;

const handlers = new Map<string, PermissionHandler>();

export function registerPermissionHandler(token: string, handler: PermissionHandler): void {
  handlers.set(token, handler);
}

export function unregisterPermissionHandler(token: string): void {
  handlers.delete(token);
}

/**
 * Route an incoming permission request to the session that owns `token`.
 * If no handler is registered (e.g. the run already ended), deny safely.
 */
export async function resolvePermissionRequest(
  token: string,
  request: PermissionRequest,
): Promise<PermissionDecision> {
  const handler = handlers.get(token);
  if (!handler) {
    return { behavior: "deny", message: "No active session for this permission request." };
  }
  try {
    return await handler(request);
  } catch (error) {
    return {
      behavior: "deny",
      message: error instanceof Error ? error.message : "Permission handler failed.",
    };
  }
}
