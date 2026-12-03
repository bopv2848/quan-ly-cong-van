"use client";

import { Type } from "lucide-react";
import { useEffect, useSyncExternalStore } from "react";

export type FontScale = "normal" | "large" | "xlarge";

const STORAGE_KEY = "thcs_tan_hai_font_scale";
const FONT_CHANGE_EVENT = "thcs-font-scale-change";

const SCALE_OPTIONS: Array<{ value: FontScale; label: string }> = [
  { value: "normal", label: "Chuẩn" },
  { value: "large", label: "Lớn" },
  { value: "xlarge", label: "Rất lớn" },
];

function readStoredScale(): FontScale {
  if (typeof window === "undefined") return "normal";
  const saved = window.localStorage.getItem(STORAGE_KEY);
  if (saved === "large" || saved === "xlarge" || saved === "normal") {
    return saved;
  }
  return "normal";
}

function subscribeScale(callback: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  window.addEventListener("storage", callback);
  window.addEventListener(FONT_CHANGE_EVENT, callback);
  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener(FONT_CHANGE_EVENT, callback);
  };
}

export function FontSizeSwitcher() {
  const scale = useSyncExternalStore<FontScale>(
    subscribeScale,
    readStoredScale,
    () => "normal"
  );

  useEffect(() => {
    document.documentElement.dataset.fontScale = scale;
  }, [scale]);

  function handleSelect(nextScale: FontScale) {
    window.localStorage.setItem(STORAGE_KEY, nextScale);
    document.documentElement.dataset.fontScale = nextScale;
    window.dispatchEvent(new Event(FONT_CHANGE_EVENT));
  }

  return (
    <div className="rounded-lg border border-white/15 bg-white/5 p-2">
      <div className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-sky-100">
        <Type className="h-3.5 w-3.5 shrink-0" />
        <span>Cỡ chữ hiển thị</span>
      </div>
      <div className="grid grid-cols-3 gap-1">
        {SCALE_OPTIONS.map((opt) => {
          const active = scale === opt.value;
          return (
            <button
              key={opt.value}
              type="button"
              onClick={() => handleSelect(opt.value)}
              aria-pressed={active}
              className={`rounded px-1.5 py-1 text-xs font-semibold transition-colors ${
                active
                  ? "bg-white text-brand-navy shadow-xs"
                  : "text-sky-100 hover:bg-white/10"
              }`}
            >
              {opt.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
