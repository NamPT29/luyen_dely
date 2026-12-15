import type { LucideIcon } from "lucide-react";
import Link from "next/link";

export function PageHeader({ title, description, actions }: { title: string; description?: React.ReactNode; actions?: React.ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">{title}</h1>
        {description && <p className="mt-1 text-sm text-slate-500">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

const tones = {
  brand: "bg-brand-50 text-brand-700",
  green: "bg-emerald-50 text-emerald-700",
  amber: "bg-amber-50 text-amber-700",
  red: "bg-rose-50 text-rose-700",
  slate: "bg-slate-100 text-slate-600",
  violet: "bg-violet-50 text-violet-700",
} as const;
export type Tone = keyof typeof tones;

export function Badge({ tone = "slate", children, className = "" }: { tone?: Tone; children: React.ReactNode; className?: string }) {
  return <span className={`badge ${tones[tone]} ${className}`}>{children}</span>;
}

export function StatCard({ icon: Icon, label, value, hint, tone = "brand" }: { icon: LucideIcon; label: string; value: React.ReactNode; hint?: string; tone?: Tone }) {
  return (
    <div className="card flex items-start gap-4 p-5">
      <div className={`rounded-lg p-2.5 ${tones[tone]}`}><Icon className="size-5" /></div>
      <div className="min-w-0">
        <p className="text-sm text-slate-500">{label}</p>
        <p className="mt-0.5 text-2xl font-bold text-slate-900">{value}</p>
        {hint && <p className="mt-0.5 text-xs text-slate-400">{hint}</p>}
      </div>
    </div>
  );
}

export function Progress({ value, tone = "brand", className = "" }: { value: number; tone?: "brand" | "green"; className?: string }) {
  const pct = Math.max(0, Math.min(100, value));
  return (
    <div className={`h-2 overflow-hidden rounded-full bg-slate-100 ${className}`} role="progressbar" aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100}>
      <div className={`h-full rounded-full transition-all ${tone === "green" ? "bg-emerald-500" : "bg-brand-500"}`} style={{ width: `${pct}%` }} />
    </div>
  );
}

export function EmptyState({ icon: Icon, title, description, action }: { icon: LucideIcon; title: string; description?: string; action?: { href: string; label: string } }) {
  return (
    <div className="card flex flex-col items-center px-6 py-12 text-center">
      <div className="rounded-full bg-slate-100 p-3 text-slate-400"><Icon className="size-6" /></div>
      <p className="mt-4 font-semibold text-slate-900">{title}</p>
      {description && <p className="mt-1 max-w-sm text-sm text-slate-500">{description}</p>}
      {action && <Link href={action.href} className="btn mt-5">{action.label}</Link>}
    </div>
  );
}

export const LEVEL_LABEL: Record<number, string> = { 1: "Nhận biết", 2: "Thông hiểu", 3: "Vận dụng", 4: "Vận dụng cao" };
export const LEVEL_TONE: Record<number, Tone> = { 1: "green", 2: "brand", 3: "amber", 4: "red" };
export const TYPE_LABEL = { mcq: "Trắc nghiệm", tf: "Đúng/Sai", numeric: "Trả lời ngắn" } as const;
export const TYPE_TONE: Record<keyof typeof TYPE_LABEL, Tone> = { mcq: "brand", tf: "violet", numeric: "amber" };
export const STATUS_LABEL = { correct: "Đúng", partial: "Đúng một phần", wrong: "Sai", blank: "Bỏ trống" } as const;
export const STATUS_TONE: Record<keyof typeof STATUS_LABEL, Tone> = { correct: "green", partial: "amber", wrong: "red", blank: "slate" };

/** Diem dang 7,25 (dau phay kieu Viet). */
export const fmt = (n: number | null | undefined, digits = 2) =>
  n == null ? "–" : n.toLocaleString("vi-VN", { maximumFractionDigits: digits });
export const to10 = (score: number | null, max: number | null) => (score == null || !max ? null : Math.round((score / max) * 100) / 10);
