"use client";

import { FileUp, Loader2 } from "lucide-react";
import { useRef, useState, type ChangeEvent } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { useConsole } from "@/hooks/use-console-store";
import { cn } from "@/lib/utils";
import type { SourceUpload } from "@/lib/ws-protocol";

const ACCEPTED_SOURCE_TYPES = [
  ".pdf",
  ".xlsx",
  ".xls",
  ".csv",
  ".png",
  ".jpg",
  ".jpeg",
  ".tiff",
  ".tif",
  ".webp",
  ".docx",
  ".doc",
  ".txt",
  ".md",
].join(",");

const PHASE_COLOR: Record<string, string> = {
  start: "text-warning",
  progress: "text-chart-2",
  done: "text-success",
  error: "text-destructive",
};

function fileToSourceUpload(file: File): Promise<SourceUpload> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = reader.result as string;
      const base64 = result.includes(",") ? result.split(",")[1] : result;
      resolve({
        name: file.name,
        mediaType: file.type || "application/octet-stream",
        dataBase64: base64,
      });
    };
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

export function DocumentUpload() {
  const { state, bridge } = useConsole();
  const fileRef = useRef<HTMLInputElement>(null);
  const [autoIngest, setAutoIngest] = useState(true);
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [reading, setReading] = useState(false);

  const uploads = Object.values(state.uploads).sort((a, b) => b.updatedAt - a.updatedAt);

  const onPickFiles = (event: ChangeEvent<HTMLInputElement>) => {
    setSelectedFiles(Array.from(event.target.files ?? []));
  };

  const upload = async () => {
    if (selectedFiles.length === 0 || reading) return;
    setReading(true);
    try {
      const files = await Promise.all(selectedFiles.map(fileToSourceUpload));
      bridge.uploadDocuments(files, autoIngest);
      toast.message("Document upload queued", {
        description: `${files.length} file${files.length === 1 ? "" : "s"} selected`,
      });
      setSelectedFiles([]);
      if (fileRef.current) fileRef.current.value = "";
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not read selected files");
    } finally {
      setReading(false);
    }
  };

  return (
    <div className="space-y-3 rounded-xl border p-4">
      <div className="flex items-center gap-2">
        <FileUp className="text-primary size-4" />
        <h3 className="text-sm font-medium">Upload documents</h3>
      </div>
      <p className="text-muted-foreground text-xs">
        Save PDFs, Office files, text, markdown, spreadsheets, and images into{" "}
        <span className="font-mono">vault/sources/</span>, then optionally ingest them.
      </p>

      <input
        ref={fileRef}
        type="file"
        accept={ACCEPTED_SOURCE_TYPES}
        multiple
        hidden
        onChange={onPickFiles}
      />

      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          variant="outline"
          className="h-9"
          onClick={() => fileRef.current?.click()}
        >
          Select files
        </Button>
        <Button
          type="button"
          className="h-9 gap-1.5"
          disabled={selectedFiles.length === 0 || reading}
          onClick={() => void upload()}
        >
          {reading && <Loader2 className="size-3.5 animate-spin" />}
          Upload {selectedFiles.length > 0 ? `(${selectedFiles.length})` : ""}
        </Button>
      </div>

      {selectedFiles.length > 0 && (
        <div className="text-muted-foreground rounded-lg border p-2 text-xs">
          <p className="mb-1 font-medium">Selected</p>
          <ul className="space-y-0.5">
            {selectedFiles.slice(0, 5).map((file) => (
              <li key={`${file.name}-${file.size}`} className="truncate">
                {file.name}
              </li>
            ))}
            {selectedFiles.length > 5 && <li>+{selectedFiles.length - 5} more</li>}
          </ul>
        </div>
      )}

      <div className="flex items-center gap-2">
        <Switch
          id="auto-ingest-upload"
          checked={autoIngest}
          onCheckedChange={setAutoIngest}
        />
        <Label htmlFor="auto-ingest-upload" className="text-xs">
          Auto-ingest after upload
        </Label>
      </div>

      {uploads.length > 0 && (
        <ul className="space-y-1.5 border-t pt-2">
          {uploads.slice(0, 5).map((uploadStatus) => (
            <li key={uploadStatus.id} className="flex items-center gap-2 text-xs">
              {uploadStatus.phase !== "done" && uploadStatus.phase !== "error" ? (
                <Loader2 className="text-primary size-3 animate-spin" />
              ) : (
                <span
                  className={cn(
                    "size-1.5 rounded-full",
                    uploadStatus.phase === "done" ? "bg-success" : "bg-destructive",
                  )}
                />
              )}
              <span className={cn("shrink-0 font-medium", PHASE_COLOR[uploadStatus.phase])}>
                {uploadStatus.phase}
              </span>
              <span className="text-muted-foreground truncate">{uploadStatus.message}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
