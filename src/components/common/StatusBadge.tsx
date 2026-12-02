import { cn } from "@/utils/cn";

type BadgeTone = "navy" | "sky" | "emerald" | "amber" | "crimson" | "slate";

const TONE_CLASSES: Record<BadgeTone, string> = {
  navy: "bg-brand-navy/10 text-brand-navy border-brand-navy/20",
  sky: "bg-sky-50 text-sky-800 border-sky-200",
  emerald: "bg-emerald-50 text-emerald-800 border-emerald-200",
  amber: "bg-amber-50 text-amber-800 border-amber-200",
  crimson: "bg-red-50 text-red-700 border-red-200",
  slate: "bg-slate-100 text-slate-700 border-slate-200",
};

interface StatusBadgeProps {
  label: string;
  tone?: BadgeTone;
  className?: string;
}

export function StatusBadge({
  label,
  tone = "slate",
  className,
}: StatusBadgeProps) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium whitespace-nowrap",
        TONE_CLASSES[tone],
        className
      )}
    >
      {label}
    </span>
  );
}
