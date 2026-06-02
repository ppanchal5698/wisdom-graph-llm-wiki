"use client";

import { X } from "lucide-react";
import Image from "next/image";

import type { ImageAttachment } from "@/lib/ws-protocol";

export function AttachmentTray({
  attachments,
  onRemove,
}: {
  attachments: ImageAttachment[];
  onRemove: (name: string) => void;
}) {
  if (attachments.length === 0) return null;

  return (
    <div className="flex flex-wrap gap-2 px-1 pb-2">
      {attachments.map((img) => (
        <div
          key={img.name}
          className="group relative size-14 overflow-hidden rounded-lg border"
        >
          <Image
            src={`data:${img.mediaType};base64,${img.dataBase64}`}
            alt={img.name}
            fill
            unoptimized
            className="object-cover"
          />
          <button
            type="button"
            onClick={() => onRemove(img.name)}
            aria-label={`Remove ${img.name}`}
            className="bg-background/80 text-foreground absolute top-0.5 right-0.5 rounded-full p-0.5 opacity-0 transition group-hover:opacity-100"
          >
            <X className="size-3" />
          </button>
        </div>
      ))}
    </div>
  );
}
