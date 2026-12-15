"use client";
import Link from "next/link";
import { BookMarked, Clock, Home, RotateCcw } from "lucide-react";
import type { AttemptView } from "@/services/attempts";
import { fmt, to10 } from "../ui";
import { SECTION_META, type Section } from "./sections";

function duration(a: AttemptView) {
  if (!a.submittedAt) return "–";
  const s = Math.max(0, Math.round((new Date(a.submittedAt).getTime() - new Date(a.startedAt).getTime()) / 1000));
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
  return h ? `${h} giờ ${m} phút` : m ? `${m} phút ${sec} giây` : `${sec} giây`;
}

export function ResultSummary({ view, sections, onRetry, retrying }: { view: AttemptView; sections: Section[]; onRetry?: () => void; retrying: boolean }) {
  const items = view.items;
  const by = (st: string) => items.filter((i) => i.reveal?.result.status === st).length;
  const s10 = to10(view.score, view.maxScore);
  const pct = s10 == null ? 0 : s10 * 10;
  const ring = pct >= 80 ? "#10b981" : pct >= 50 ? "#3b6cf6" : "#f43f5e";
  const counts = [
    { label: "Đúng", n: by("correct"), cls: "text-emerald-600" },
    { label: "Đúng một phần", n: by("partial"), cls: "text-amber-600" },
    { label: "Sai", n: by("wrong"), cls: "text-rose-600" },
    { label: "Bỏ trống", n: items.filter((i) => !i.reveal || i.reveal.result.status === "blank").length, cls: "text-slate-500" },
  ];
  return (
    <section className="card overflow-hidden">
      <div className="flex flex-col gap-6 p-6 sm:flex-row sm:items-center">
        <div className="relative mx-auto grid size-36 shrink-0 place-items-center rounded-full sm:mx-0"
          style={{ background: `conic-gradient(${ring} ${pct * 3.6}deg, #e2e8f0 0deg)` }}>
          <div className="grid size-28 place-items-center rounded-full bg-white text-center">
            <div>
              <p className="text-3xl font-bold text-slate-900">{fmt(s10, 1)}</p>
              <p className="text-xs text-slate-500">thang điểm 10</p>
            </div>
          </div>
        </div>
        <div className="flex-1">
          <h2 className="text-xl font-bold text-slate-900">{view.mode === "exam" ? "Kết quả bài thi" : "Kết quả luyện tập"}</h2>
          <p className="mt-1 text-sm text-slate-500">
            Đạt {fmt(view.score)}/{fmt(view.maxScore)} điểm · <Clock className="inline size-3.5" /> {duration(view)}
            {view.autoSubmitted && <span className="ml-2 text-amber-600">· Tự nộp khi hết giờ</span>}
          </p>
          <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
            {counts.map((c) => (
              <div key={c.label} className="rounded-lg bg-slate-50 px-3 py-2">
                <p className={`text-xl font-bold ${c.cls}`}>{c.n}</p>
                <p className="text-xs text-slate-500">{c.label}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
      {sections.length > 1 && (
        <div className="grid border-t border-slate-100 sm:grid-cols-3">
          {sections.map((s) => {
            const earned = s.items.reduce((t, { item }) => t + (item.reveal?.result.earned ?? 0), 0);
            const max = s.items.reduce((t, { item }) => t + (item.reveal?.result.max ?? 0), 0);
            return (
              <div key={s.type} className="border-slate-100 px-6 py-4 sm:border-r sm:last:border-r-0">
                <p className="text-xs font-semibold text-slate-500 uppercase">Phần {SECTION_META[s.type].roman} · {s.items.length} câu</p>
                <p className="mt-1 text-sm text-slate-700"><b className="text-slate-900">{fmt(earned)}</b>/{fmt(max)} điểm</p>
              </div>
            );
          })}
        </div>
      )}
      <div className="flex flex-wrap gap-2 border-t border-slate-100 bg-slate-50/60 px-6 py-4">
        {onRetry && <button className="btn" onClick={onRetry} disabled={retrying}><RotateCcw className="size-4" />{retrying ? "Đang mở…" : view.mode === "exam" ? "Làm lại đề này" : "Luyện tiếp"}</button>}
        <Link href="/wrong" className="btn-secondary"><BookMarked className="size-4" />Sổ câu sai</Link>
        <Link href="/" className="btn-ghost"><Home className="size-4" />Về tổng quan</Link>
      </div>
    </section>
  );
}
