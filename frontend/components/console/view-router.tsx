"use client";

import { AutomationPanel } from "@/components/automations/automation-panel";
import { ChatView } from "@/components/chat/chat-view";
import { DashboardView } from "@/components/dashboard/dashboard-view";
import { KnowledgeGraph } from "@/components/graph/knowledge-graph";
import { SessionsView } from "@/components/sessions/sessions-view";
import { SettingsView } from "@/components/settings/settings-view";
import { VaultBrowser } from "@/components/vault/vault-browser";
import { useConsole } from "@/hooks/use-console-store";

export function ViewRouter() {
  const { state } = useConsole();

  switch (state.ui.activeView) {
    case "chat":
      return <ChatView />;
    case "dashboard":
      return <DashboardView />;
    case "vault":
      return <VaultBrowser />;
    case "graph":
      return <KnowledgeGraph />;
    case "sessions":
      return <SessionsView />;
    case "automations":
      return <AutomationPanel />;
    case "settings":
      return <SettingsView />;
    default:
      return null;
  }
}
