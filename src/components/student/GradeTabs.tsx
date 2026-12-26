"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ClipboardList, Layers } from "lucide-react";
import type { GradeCounts } from "@/services/dashboard";

/** Dau trang lop: doi lop (giu tab dang xem) + 2 tab Luyen chuyen de / Luyen de. */
export function GradeTabs({ grade, counts }: { grade: number; counts: GradeCounts }) {
  const path = usePathname();
  const tab = path.includes("/luyen-de") ? "luyen-de" : "chuyen-de";
  const cur = counts.find((c) => c.grade === grade);
  return (
    <div className="mb-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs font-semibold tracking-wide text-brand-600 uppercase">Vật lí</p>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 md:text-3xl">Lớp {grade}</h1>
        </div>
        <div className="inline-flex rounded-full bg-slate-100 p-1" role="tablist" aria-label="Chọn lớp">
          {counts.map((c) => (
            <Link key={c.grade} href={`/lop/${c.grade}/${tab}`} role="tab" aria-selected={c.grade === grade}
              className={`rounded-full px-4 py-1.5 text-sm font-semibold transition ${c.grade === grade ? "bg-white text-brand-700 shadow-sm" : "text-slate-500 hover:text-slate-800"}`}>
              Lớp {c.grade}
            </Link>
          ))}
        </div>
      </div>
      <div className="mt-5 grid grid-cols-2 gap-2 rounded-2xl bg-slate-100 p-1.5 sm:inline-grid sm:min-w-[440px]" role="tablist" aria-label="Chế độ luyện">
        {([
          ["chuyen-de", "Luyện chuyên đề", `${cur?.topics ?? 0} chuyên đề`, Layers],
          ["luyen-de", "Luyện đề", `${cur?.exams ?? 0} đề thi`, ClipboardList],
        ] as const).map(([k, label, hint, Icon]) => (
          <Link key={k} href={`/lop/${grade}/${k}`} role="tab" aria-selected={tab === k}
            className={`flex items-center gap-3 rounded-xl px-4 py-2.5 transition ${tab === k ? "bg-white shadow-sm" : "hover:bg-white/60"}`}>
            <span className={`grid size-9 shrink-0 place-items-center rounded-lg ${tab === k ? "bg-brand-600 text-white" : "bg-white text-slate-500"}`}><Icon className="size-5" /></span>
            <span className="min-w-0 leading-tight">
              <span className={`block text-sm font-semibold ${tab === k ? "text-slate-900" : "text-slate-600"}`}>{label}</span>
              <span className="block text-xs text-slate-500">{hint}</span>
            </span>
          </Link>
        ))}
      </div>
    </div>
  );
}
