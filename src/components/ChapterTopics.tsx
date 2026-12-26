"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ArrowLeft, ArrowRight, BookOpen, CheckCircle2, Shuffle } from "lucide-react";
import type { ChapterOverview } from "@/services/topics";
import { EmptyState, Progress } from "./ui";

type Topic = ChapterOverview["topics"][number];

const KINDS = [
  ["qualitative", "Câu hỏi định tính", "Hiểu bản chất, giải thích hiện tượng"],
  ["quantitative", "Câu hỏi định lượng", "Bài tập tính toán"],
] as const;

export function ChapterTopics({ data }: { data: ChapterOverview }) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState("");
  const start = async (key: string, body: object) => {
    setBusy(key); setError("");
    const r = await fetch("/api/attempts", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    const j = await r.json().catch(() => ({}));
    if (r.ok) router.push(`/attempts/${j.id}`); else { setError(j.error ?? "Có lỗi xảy ra"); setBusy(null); }
  };
  const total = data.topics.reduce((s, t) => s + t.total, 0);
  const done = data.topics.reduce((s, t) => s + t.done, 0);

  const row = (t: Topic, i: number) => {
    const pct = t.total ? (t.done / t.total) * 100 : 0;
    const finished = t.total > 0 && t.correctCount >= t.total;
    return (
      <li key={t.id} className="card flex flex-col gap-4 p-5 sm:flex-row sm:items-center">
        <span className={`grid size-10 shrink-0 place-items-center rounded-full text-sm font-bold ${finished ? "bg-emerald-100 text-emerald-700" : "bg-brand-50 text-brand-700"}`}>
          {finished ? <CheckCircle2 className="size-5" /> : i + 1}
        </span>
        <div className="min-w-0 flex-1">
          <h3 className="font-semibold text-slate-900">{t.title}</h3>
          <div className="mt-2 flex items-center gap-3">
            <Progress value={pct} tone={finished ? "green" : "brand"} className="max-w-xs flex-1" />
            <span className="text-xs whitespace-nowrap text-slate-500">{t.done}/{t.total} câu{t.done > 0 ? ` · đúng ${Math.round((t.correctCount / t.done) * 100)}%` : ""}</span>
          </div>
        </div>
        {t.inProgressId ? (
          <Link href={`/attempts/${t.inProgressId}`} className="btn bg-amber-500 hover:bg-amber-600">Tiếp tục <ArrowRight className="size-4" /></Link>
        ) : (
          <button className={t.done > 0 ? "btn-secondary" : "btn"} disabled={busy !== null} onClick={() => start(t.id, { mode: "practice", topicId: t.id })}>
            {busy === t.id ? "Đang mở…" : t.done > 0 ? "Luyện lại" : "Bắt đầu"} <ArrowRight className="size-4" />
          </button>
        )}
      </li>
    );
  };

  return (
    <div>
      <Link href="/" className="mb-2 inline-flex items-center gap-1 text-sm text-slate-500 hover:text-slate-700"><ArrowLeft className="size-4" />Tổng quan</Link>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold tracking-wide text-brand-600 uppercase">Vật lí {data.chapter.grade}</p>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">{data.chapter.name}</h1>
          <p className="mt-1 text-sm text-slate-500">{data.topics.length} chuyên đề · {total} câu · đã làm {done} câu. Luyện lần lượt từng câu, bấm “Kiểm tra” để xem đáp án và lời giải.</p>
        </div>
        {data.totalQuestions > 0 && (
          <button className="btn-secondary" disabled={busy !== null} onClick={() => start("mix", { mode: "practice", chapterId: data.chapter.id, count: 10 })}>
            <Shuffle className="size-4" />{busy === "mix" ? "Đang mở…" : "Luyện ngẫu nhiên 10 câu"}
          </button>
        )}
      </div>
      {error && <p className="mb-4 rounded-lg bg-rose-50 px-4 py-3 text-sm text-rose-700" role="alert">{error}</p>}

      {data.topics.length === 0 ? (
        <EmptyState icon={BookOpen} title="Chương này chưa có chuyên đề" description="Giáo viên có thể nhập tài liệu chuyên đề từ file Word trong trang quản trị." />
      ) : (
        <div className="space-y-8">
          {KINDS.map(([kind, label, hint]) => {
            const list = data.topics.filter((t) => t.kind === kind);
            if (list.length === 0) return null;
            return (
              <section key={kind} aria-labelledby={`k-${kind}`}>
                <div className="mb-3 flex flex-wrap items-baseline gap-x-3">
                  <h2 id={`k-${kind}`} className="text-lg font-semibold text-slate-900">{label}</h2>
                  <span className="text-sm text-slate-500">{hint} · {list.length} chuyên đề</span>
                </div>
                <ol className="space-y-3">{list.map(row)}</ol>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
