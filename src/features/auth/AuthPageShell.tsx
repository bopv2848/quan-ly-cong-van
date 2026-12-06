import type { ReactNode } from "react";

interface AuthPageShellProps {
  children: ReactNode;
}

export function AuthPageShell({ children }: AuthPageShellProps) {
  return (
    <main className="relative flex min-h-screen flex-col items-center justify-center overflow-hidden bg-surface px-4 py-8">
      {/* Subtle executive navy-blue ambient accents (no purple) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-32 -left-24 h-80 w-80 rounded-full bg-brand-navy/8 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-24 -bottom-32 h-80 w-80 rounded-full bg-brand-sky/10 blur-3xl"
      />
      <div className="relative z-10 flex w-full flex-col items-center">
        {children}
        <p className="mt-6 text-center text-xs text-ink-muted">
          © {new Date().getFullYear()} Trường THCS Tân Hải • Chuẩn Nghị định 30/2020/NĐ-CP
        </p>
      </div>
    </main>
  );
}
