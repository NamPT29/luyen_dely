"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { AlarmClock, CheckCircle2, Clock, Eye, FileText, Play, RotateCcw, Save, Trophy, X } from "lucide-react";
import { fmt } from "../ui";

export interface ExamCardData {
  id: string; title: string; short: string; durationMinutes: number; questionCount: number;
  attempts: number; best10: number | null; last10: number | null; inProgressId: string | null; lastSubmittedId: string | null;
}

const scoreTone = (s: number) => (s >= 8 ? "bg-emerald-50 text-emerald-700 ring-emerald-200" : s >= 5 ? "bg-amber-50 text-amber-700 ring-amber-200" : "bg-rose-50 text-rose-700 ring-rose-200");

export function ExamCard({ e, index }: { e: ExamCardData; index: number }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const startRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    startRef.current?.focus();
    const onKey = (ev: KeyboardEvent) => { if (ev.key === "Escape" && !busy) setOpen(false); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, busy]);

  const start = async () => {
    setBusy(true); setErr("");
    const r = await fetch("/api/attempts", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ mode: "exam", examId: e.id }) });
    const j = await r.json().catch(() => ({}));
    if (r.ok) router.push(`/attempts/${j.id}`); else { setErr(j.error ?? "Có lỗi xảy ra"); setBusy(false); }
  };
  const num = e.short.match(/(\d+)\s*$/)?.[1] ?? String(index + 1).padStart(2, "0");

  return (
    <div className={`card flex flex-col p-4 transition hover:shadow-md ${e.inProgressId ? "border-amber-300 ring-1 ring-amber-200" : ""}`}>
      <div className="flex items-start gap-3">
        <span className={`grid size-12 shrink-0 place-items-center rounded-xl text-lg font-bold tabular-nums ${e.attempts > 0 ? "bg-emerald-50 text-emerald-700" : "bg-brand-50 text-brand-700"}`}>{num}</span>
        <div className="min-w-0 flex-1">
          <h3 className="font-semibold text-slate-900" title={e.title}>{e.short}</h3>
          <p className="mt-0.5 flex flex-wrap gap-x-3 text-xs text-slate-500">
            <span className="inline-flex items-center gap-1"><FileText className="size-3.5" />{e.questionCount} câu</span>
            <span className="inline-flex items-center gap-1"><Clock className="size-3.5" />{e.durationMinutes} phút</span>
          </p>
        </div>
        {e.best10 != null && (
          <span className={`inline-flex shrink-0 flex-col items-center rounded-lg px-2 py-1 ring-1 ${scoreTone(e.best10)}`} title="Điểm cao nhất">
            <span className="text-base leading-none font-bold">{fmt(e.best10, 1)}</span><span className="text-[10px]">cao nhất</span>
          </span>
        )}
      </div>
      <p className="mt-3 text-xs text-slate-500">
        {e.inProgressId ? <span className="inline-flex items-center gap-1 font-medium text-amber-700"><AlarmClock className="size-3.5" />Đang làm dở, đồng hồ vẫn chạy</span>
          : e.attempts > 0 ? <span className="inline-flex items-center gap-1"><CheckCircle2 className="size-3.5 text-emerald-600" />Đã làm {e.attempts} lần{e.last10 != null ? ` · lần gần nhất ${fmt(e.last10, 1)} điểm` : ""}</span>
          : "Chưa làm"}
      </p>
      <div className="mt-3 flex gap-2">
        {e.inProgressId ? (
          <Link href={`/attempts/${e.inProgressId}`} className="btn flex-1 bg-amber-500 hover:bg-amber-600">Tiếp tục làm</Link>
        ) : (
          <button className={`${e.attempts > 0 ? "btn-secondary" : "btn"} flex-1`} onClick={() => setOpen(true)}>
            {e.attempts > 0 ? <><RotateCcw className="size-4" />Làm lại</> : <><Play className="size-4" />Làm bài</>}
          </button>
        )}
        {e.lastSubmittedId && !e.inProgressId && <Link href={`/attempts/${e.lastSubmittedId}`} className="btn-secondary" title="Xem bài làm gần nhất"><Eye className="size-4" />Xem bài</Link>}
      </div>

      {open && (
        <div className="fixed inset-0 z-50 grid place-items-end bg-slate-900/40 p-0 backdrop-blur-sm sm:place-items-center sm:p-4" onClick={() => !busy && setOpen(false)}>
          <div role="dialog" aria-modal="true" aria-labelledby={`dlg-${e.id}`} className="w-full max-w-md rounded-t-2xl bg-white p-6 shadow-xl sm:rounded-2xl" onClick={(ev) => ev.stopPropagation()}>
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-semibold tracking-wide text-brand-600 uppercase">Sẵn sàng làm bài?</p>
                <h2 id={`dlg-${e.id}`} className="mt-1 text-lg font-bold text-slate-900">{e.title}</h2>
              </div>
              <button className="rounded-md p-1 text-slate-400 hover:bg-slate-100" onClick={() => setOpen(false)} aria-label="Đóng" disabled={busy}><X className="size-5" /></button>
            </div>
            <div className="mt-4 grid grid-cols-2 gap-3">
              <div className="rounded-xl bg-slate-50 p-3 text-center"><p className="text-2xl font-bold text-slate-900">{e.questionCount}</p><p className="text-xs text-slate-500">câu hỏi</p></div>
              <div className="rounded-xl bg-slate-50 p-3 text-center"><p className="text-2xl font-bold text-slate-900">{e.durationMinutes}</p><p className="text-xs text-slate-500">phút</p></div>
            </div>
            <ul className="mt-4 space-y-2 text-sm text-slate-600">
              <li className="flex gap-2"><AlarmClock className="mt-0.5 size-4 shrink-0 text-brand-600" />Đồng hồ bắt đầu chạy ngay khi bấm “Bắt đầu”, hết giờ bài tự nộp.</li>
              <li className="flex gap-2"><Save className="mt-0.5 size-4 shrink-0 text-brand-600" />Bài làm được lưu tự động, lỡ thoát ra vẫn vào làm tiếp được.</li>
              <li className="flex gap-2"><Trophy className="mt-0.5 size-4 shrink-0 text-brand-600" />Điểm, đáp án và lời giải hiện sau khi nộp bài.</li>
            </ul>
            {err && <p className="mt-3 rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700" role="alert">{err}</p>}
            <div className="mt-6 flex gap-2">
              <button className="btn-secondary flex-1" onClick={() => setOpen(false)} disabled={busy}>Để sau</button>
              <button ref={startRef} className="btn flex-1" onClick={start} disabled={busy}><Play className="size-4" />{busy ? "Đang mở…" : "Bắt đầu"}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
