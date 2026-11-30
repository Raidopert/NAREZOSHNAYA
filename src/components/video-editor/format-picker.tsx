"use client";

import { FORMAT_PRESETS, FormatPreset } from "@/lib/video-types";
import { cn } from "@/lib/utils";

type Props = {
  value: string;
  onChange: (preset: FormatPreset) => void;
};

export function FormatPicker({ value, onChange }: Props) {
  return (
    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2">
      {FORMAT_PRESETS.map((p) => {
        const active = p.id === value;
        const previewW = 28;
        const previewH = Math.round((p.height / p.width) * previewW);
        return (
          <button
            type="button"
            key={p.id}
            onClick={() => onChange(p)}
            className={cn(
              "flex flex-col items-start gap-2 rounded-lg border p-3 text-left transition-colors",
              "hover:border-primary/60 hover:bg-accent/40",
              active
                ? "border-primary bg-primary/10 ring-1 ring-primary"
                : "border-border bg-card"
            )}
            aria-pressed={active}
          >
            <div className="flex w-full items-center justify-between">
              <span className="text-sm font-medium leading-tight">
                {p.label}
              </span>
              <div
                className="rounded-sm bg-muted ring-1 ring-border"
                style={{
                  width: `${previewW}px`,
                  height: `${Math.max(8, previewH)}px`,
                }}
                aria-hidden
              />
            </div>
            <span className="text-[11px] font-mono text-muted-foreground">
              {p.width}×{p.height}
            </span>
            <span className="text-[11px] leading-snug text-muted-foreground">
              {p.hint}
            </span>
          </button>
        );
      })}
    </div>
  );
}
