"use client";

import { Cpu, DatabaseBackup, SlidersHorizontal } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";

import { SkinSwitcher } from "@/components/common/skin-switcher";
import { ThemeSwitcher } from "@/components/common/theme-switcher";
import { ModelPicker } from "@/components/models/model-picker";
import { OptionsPanel } from "@/components/settings/options-panel";
import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
    AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useConsole } from "@/hooks/use-console-store";

function VaultPanel() {
  const { bridge, state } = useConsole();
  const [resetting, setResetting] = useState(false);
  const resetInitiatedAt = useRef<number | null>(null);

  useEffect(() => {
    if (!state.vaultLastReset || resetInitiatedAt.current === null) return;
    if (state.vaultLastReset.at < resetInitiatedAt.current) return;

    setResetting(false);
    resetInitiatedAt.current = null;

    if (state.vaultLastReset.error) {
      toast.error(`Vault reset failed: ${state.vaultLastReset.error}`);
    } else {
      toast.success("Vault reset to factory state.");
    }
  }, [state.vaultLastReset]);

  function handleConfirm() {
    setResetting(true);
    resetInitiatedAt.current = Date.now();
    bridge.resetVault();
  }

  return (
    <div className="mx-auto max-w-2xl p-6 space-y-6">
      <div>
        <h3 className="font-semibold">Vault</h3>
        <p className="text-muted-foreground text-sm mt-1">
          Manage the knowledge vault that Claude Code reads and writes.
        </p>
      </div>

      <div className="rounded-lg border border-destructive/40 bg-destructive/5 p-4 space-y-3">
        <div>
          <p className="text-sm font-semibold text-destructive">Danger zone</p>
          <p className="text-muted-foreground text-sm mt-1">
            Resetting the vault permanently deletes all generated pages and
            attachments and resets the index and log. Source documents in{" "}
            <code className="text-xs">vault/sources/</code> are preserved.
          </p>
        </div>
        <AlertDialog>
          <AlertDialogTrigger asChild>
            <Button
              variant="destructive"
              size="sm"
              disabled={resetting}
            >
              {resetting ? "Resetting…" : "Reset vault to factory state"}
            </Button>
          </AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Reset vault to factory state?</AlertDialogTitle>
              <AlertDialogDescription>
                All generated wiki pages and attachments will be permanently
                deleted. The index and log will be cleared. Source documents in{" "}
                <code className="text-xs">vault/sources/</code> will not be
                affected. This action cannot be undone.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancel</AlertDialogCancel>
              <AlertDialogAction
                className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                onClick={handleConfirm}
              >
                Reset vault
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>
    </div>
  );
}

export function SettingsView() {
  return (
    <div className="mx-auto h-full w-full max-w-3xl overflow-y-auto">
      <Tabs defaultValue="agent" className="flex h-full flex-col">
        <div className="flex flex-wrap items-center gap-3 border-b px-6 pt-6 pb-3">
          <div className="mr-auto">
            <h2 className="text-lg font-semibold">Settings</h2>
            <p className="text-muted-foreground text-sm">
              Configure the agent, model and appearance.
            </p>
          </div>
          <ThemeSwitcher />
          <SkinSwitcher />
        </div>

        <TabsList className="mx-6 mt-3 w-fit">
          <TabsTrigger value="agent" className="gap-1.5">
            <SlidersHorizontal className="size-4" />
            Agent
          </TabsTrigger>
          <TabsTrigger value="model" className="gap-1.5">
            <Cpu className="size-4" />
            Model
          </TabsTrigger>
          <TabsTrigger value="vault" className="gap-1.5">
            <DatabaseBackup className="size-4" />
            Vault
          </TabsTrigger>
        </TabsList>

        <TabsContent value="agent" className="m-0 flex-1">
          <OptionsPanel />
        </TabsContent>
        <TabsContent value="model" className="m-0 flex-1">
          <div className="mx-auto max-w-2xl p-6">
            <ModelPicker />
          </div>
        </TabsContent>
        <TabsContent value="vault" className="m-0 flex-1">
          <VaultPanel />
        </TabsContent>
      </Tabs>
    </div>
  );
}
