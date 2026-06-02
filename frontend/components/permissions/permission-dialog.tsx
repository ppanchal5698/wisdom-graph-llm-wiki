"use client";

import { ShieldAlert } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog";
import { useConsole } from "@/hooks/use-console-store";

export function PermissionDialog() {
  const { state, dispatch, bridge } = useConsole();
  const request = state.permission;
  const open = request != null;

  const respond = (decision: "allow" | "deny", always = false) => {
    if (!request) return;
    bridge.respondPermission(request.requestId, decision, always);
    dispatch({ type: "dismiss_permission" });
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next && request) respond("deny");
      }}
    >
      <DialogContent className="sm:max-w-lg" showCloseButton={false}>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <span className="bg-warning/15 text-warning grid size-8 place-items-center rounded-lg">
              <ShieldAlert className="size-4" />
            </span>
            Permission requested
          </DialogTitle>
          <DialogDescription>
            Claude Code wants to use{" "}
            <span className="text-foreground font-mono font-medium">
              {request?.tool}
            </span>
            .
          </DialogDescription>
        </DialogHeader>

        {request?.input != null && (
          <pre className="bg-muted/50 max-h-60 overflow-auto rounded-lg border p-3 text-xs">
            {JSON.stringify(request.input, null, 2)}
          </pre>
        )}

        <DialogFooter className="gap-2 sm:justify-between">
          <Button variant="ghost" onClick={() => respond("deny")}>
            Deny
          </Button>
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => respond("allow", true)}>
              Always allow
            </Button>
            <Button onClick={() => respond("allow")}>Allow once</Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
