"use client";

import { Palette } from "lucide-react";

import { SKIN_LABELS, useSkin, type Skin } from "@/components/common/skin-provider";
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";

const SWATCH: Record<Skin, string> = {
  cockpit: "oklch(0.72 0.16 250)",
  aurora: "oklch(0.74 0.16 175)",
  nebula: "oklch(0.68 0.21 320)",
  ember: "oklch(0.72 0.18 45)",
  mono: "oklch(0.78 0.01 255)",
};

export function SkinSwitcher() {
  const { skin, setSkin, skins } = useSkin();

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        className="text-muted-foreground hover:text-foreground hover:bg-accent flex size-8 items-center justify-center rounded-md transition-colors"
        aria-label="Accent skin"
      >
        <Palette className="size-4" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-40">
        <DropdownMenuLabel className="text-muted-foreground text-xs">
          Accent skin
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        {skins.map((value) => (
          <DropdownMenuItem
            key={value}
            onClick={() => setSkin(value)}
            className={cn("gap-2", skin === value && "text-foreground font-medium")}
          >
            <span
              className="size-3.5 rounded-full ring-1 ring-white/20"
              style={{ background: SWATCH[value] }}
            />
            {SKIN_LABELS[value]}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
