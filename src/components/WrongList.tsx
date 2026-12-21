"use client";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { Lightbulb, RotateCcw } from "lucide-react";
import type { wrongNotebook } from "@/services/attempts";
import { formatKey, formatResponse } from "@/lib/format";
import { MathText } from "./Math";
import { QuestionImage } from "./QuestionImage";
import { Badge, LEVEL_LABEL, LEVEL_TONE, STATUS_LABEL, STATUS_TONE, TYPE_LABEL } from "./ui";

type Row = Awaited<ReturnType<typeof wrongNotebook>>[number];

export function WrongList({ rows }: { rows: Row[] }) {
  const router = useRouter();
  const [chapter, setChapter] = useState("all");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const chapters = useMemo(() => [...new Map(rows.filter((r) => r.chapterId).map((r) => [r.chapterId!, r.chapterName!])).entries()], [rows]);
  const shown = chapter === "all" ? rows : rows.filter((r) => r.chapterId === chapter);

  const practice = async () => {
    setBusy(true); setError("");
    const body = { mode: "practice", onlyWrong: true, count: Math.min(50, Math.max(1, shown.length)), ...(chapter !== "all" ? { chapterId: chapter } : {}) };
    const r = await fetch("/api/attempts", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    const j = await r.json();
    if (r.ok) router.push(`/attempts/${j.id}`); else { setError(j.error); setBusy(false); }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <button onClick={() => setChapter("all")} className={`rounded-full px-3.5 py-1.5 text-sm font-medium ${chapter === "all" ? "bg-slate-900 text-white" : "bg-white text-slate-600 ring-1 ring-slate-200"}`}>Tất cả ({rows.length})</button>
        {chapters.map(([id, name]) => (
          <button key={id} onClick={() => setChapter(id)} className={`rounded-full px-3.5 py-1.5 text-sm font-medium ${chapter === id ? "bg-slate-900 text-white" : "bg-white text-slate-600 ring-1 ring-slate-200"}`}>
            {name.replace(/^Chương\s+\d+\.\s*/, "")} ({rows.filter((r) => r.chapterId === id).length})
          </button>
        ))}
        <button className="btn-danger ml-auto" onClick={practice} disabled={busy}><RotateCcw className="size-4" />{busy ? "Đang mở…" : `Luyện lại ${shown.length} câu`}</button>
      </div>
      {error && <p className="rounded-lg bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</p>}
      {shown.map((r) => (
        <article key={r.questionId} className="card p-5">
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <Badge tone={STATUS_TONE[r.result.status]}>{STATUS_LABEL[r.result.status]}</Badge>
            <Badge>{TYPE_LABEL[r.content.type]}</Badge>
            {r.level && <Badge tone={LEVEL_TONE[r.level]}>{LEVEL_LABEL[r.level]}</Badge>}
            {r.chapterName && <span className="text-xs text-slate-500">{r.chapterName}</span>}
            <span className="ml-auto text-xs text-slate-400">{new Date(r.lastAttemptAt).toLocaleDateString("vi-VN")}</span>
          </div>
          {r.content.statement && <div className="leading-relaxed text-slate-900"><MathText text={r.content.statement} /></div>}
          {r.content.image && <QuestionImage id={r.content.image} className="mt-2" />}
          {r.content.type !== "numeric" && (r.content.type === "mcq" ? r.content.options : r.content.statements).some(Boolean) && (
            <ol className="mt-3 grid gap-1 text-sm text-slate-700 sm:grid-cols-2">
              {(r.content.type === "mcq" ? r.content.options : r.content.statements).map((o, i) => (
                <li key={i}><b>{r.content.type === "mcq" ? "ABCD"[i] + "." : "abcd"[i] + ")"}</b> <MathText text={o} /></li>
              ))}
            </ol>
          )}
          <div className="mt-4 grid gap-2 text-sm sm:grid-cols-2">
            <p className="rounded-lg bg-rose-50 px-3 py-2"><span className="text-rose-600">Bạn trả lời:</span> <b className="text-rose-800">{formatResponse(r.response)}</b></p>
            <p className="rounded-lg bg-emerald-50 px-3 py-2"><span className="text-emerald-600">Đáp án:</span> <b className="text-emerald-800">{formatKey(r.answerKey)}</b></p>
          </div>
          {r.explanation && (
            <div className="mt-3 rounded-lg border border-brand-100 bg-brand-50/60 p-3 text-sm text-slate-700">
              <p className="mb-1 flex items-center gap-1.5 font-semibold text-brand-900"><Lightbulb className="size-4" />Lời giải</p>
              <div className="whitespace-pre-line"><MathText text={r.explanation} /></div>
            </div>
          )}
        </article>
      ))}
    </div>
  );
}
