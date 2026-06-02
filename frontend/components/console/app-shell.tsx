"use client";

import { AnimatePresence, motion } from "framer-motion";

import { CommandBar } from "@/components/console/command-bar";
import { ViewRouter } from "@/components/console/view-router";
import { ActivityBar } from "@/components/layout/activity-bar";
import { LeftRail } from "@/components/layout/left-rail";
import { RightInspector } from "@/components/layout/right-inspector";
import { StatusBar } from "@/components/layout/status-bar";
import { TopBar } from "@/components/layout/top-bar";
import { PermissionDialog } from "@/components/permissions/permission-dialog";
import {
    ResizableHandle,
    ResizablePanel,
    ResizablePanelGroup,
} from "@/components/ui/resizable";
import { useConsole } from "@/hooks/use-console-store";
import { useKeyboardShortcuts } from "@/hooks/use-keyboard-shortcuts";

export function AppShell() {
  useKeyboardShortcuts();
  const { state } = useConsole();
  const { leftRailOpen, rightRailOpen, activeView } = state.ui;

  return (
    <div className="console-bg text-foreground flex h-dvh w-full flex-col overflow-hidden">
      <div className="flex min-h-0 flex-1">
        <ActivityBar />

        <div className="flex min-w-0 flex-1 flex-col">
          <TopBar />

          <div className="min-h-0 flex-1">
            <ResizablePanelGroup orientation="horizontal" className="h-full">
              {leftRailOpen && (
                <>
                  <ResizablePanel
                    id="left-rail"
                    defaultSize="20%"
                    minSize="14%"
                    maxSize="32%"
                    className="hidden md:block"
                  >
                    <LeftRail />
                  </ResizablePanel>
                  <ResizableHandle withHandle className="hidden md:flex" />
                </>
              )}

              <ResizablePanel id="center" defaultSize="56%" minSize="30%">
                <main className="relative h-full overflow-hidden">
                  <AnimatePresence mode="wait">
                    <motion.div
                      key={activeView}
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -8 }}
                      transition={{ duration: 0.18, ease: "easeOut" }}
                      className="h-full"
                    >
                      <ViewRouter />
                    </motion.div>
                  </AnimatePresence>
                </main>
              </ResizablePanel>

              {rightRailOpen && (
                <>
                  <ResizableHandle withHandle className="hidden lg:flex" />
                  <ResizablePanel
                    id="right-inspector"
                    defaultSize="24%"
                    minSize="16%"
                    maxSize="38%"
                    className="hidden lg:block"
                  >
                    <RightInspector />
                  </ResizablePanel>
                </>
              )}
            </ResizablePanelGroup>
          </div>

          <StatusBar />
        </div>
      </div>

      <CommandBar />
      <PermissionDialog />
    </div>
  );
}
