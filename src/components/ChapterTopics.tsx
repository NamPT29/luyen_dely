"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { ArrowRight, BookOpen, CheckCircle2, ChevronDown, ChevronRight, PlayCircle, Shuffle } from "lucide-react";
import type { ChapterOverview } from "@/services/topics";
import { EmptyState, Progress } from "./ui";

type Topic = ChapterOverview["topics"][number];
type Kind = "qualitative" | "quantitative";

const KINDS: { key: Kind; label: string; hint: string }[] = [
  { key: "quantitative", label: "Định lượng", hint: "Bài tập tính toán" },
  { key: "qualitative", label: "Định tính", hint: "Hiểu bản chất, giải thích hiện tượng" },
];

/** "Bai 1. Dai cuong … – Dang 1 … – Vi du" -> nhom "Bai 1. Dai cuong …", muc "Dang 1 … – Vi du". */
function splitLesson(title: string) {
  const m = title.match(/^(Bài\s*\d+\.\s.*?)\s+–\s+(.+)$/);
  return m ? { lesson: m[1]!, section: m[2]! } : { lesson: null, section: title };
}

const sum = (ts: Topic[], f: (t: Topic) => number) => ts.reduce((s, t) => s + f(t), 0);
const isDone = (t: Topic) => t.total > 0 && t.correctCount >= t.total;

export function ChapterTopics({ data }: { data: ChapterOverview }) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState("");
  const kinds = KINDS.filter((k) => data.topics.some((t) => t.kind === k.key));
  const [kind, setKind] = useState<Kind>(kinds[0]?.key ?? "quantitative");
  const [mixCount, setMixCount] = useState(10);
  const start = async (key: string, body: object) => {
    setBusy(key); setError("");
    const r = await fetch("/api/attempts", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    const j = await r.json().catch(() => ({}));
    if (r.ok) router.push(`/attempts/${j.id}`); else { setError(j.error ?? "Có lỗi xảy ra"); setBusy(null); }
  };
  const total = sum(data.topics, (t) => t.total);
  const done = sum(data.topics, (t) => t.done);
  const pct = total ? Math.round((done / total) * 100) : 0;
  const grade = data.chapter.grade;

  // nhom chuyen de theo bai, giu dung thu tu
  const groups = useMemo(() => {
    // cung "Bai N" thi chung 1 khoi du chuyen de duoc nhap sau (vd. bo Dung/Sai them vao cuoi)
    const out: { lesson: string | null; items: (Topic & { section: string })[] }[] = [];
    const byLesson = new Map<string, (typeof out)[number]>();
    for (const t of data.topics.filter((x) => x.kind === kind)) {
      const { lesson, section } = splitLesson(t.title);
      const last = out[out.length - 1];
      const g = lesson ? byLesson.get(lesson) : last && last.lesson === null ? last : undefined;
      if (g) g.items.push({ ...t, section });
      else { const n = { lesson, items: [{ ...t, section }] }; out.push(n); if (lesson) byLesson.set(lesson, n); }
    }
    return out;
  }, [data.topics, kind]);
  // mo san: nhom co bai dang lam, neu khong thi nhom dau tien chua xong
  const openIdx = Math.max(0, groups.findIndex((g) => g.items.some((t) => t.inProgressId)) >= 0
    ? groups.findIndex((g) => g.items.some((t) => t.inProgressId))
    : groups.findIndex((g) => g.items.some((t) => !isDone(t))));

  const row = (t: Topic & { section: string }, i: number, label: string) => {
    const tp = t.total ? (t.done / t.total) * 100 : 0;
    const finished = isDone(t);
    return (
      <li key={t.id} className="flex flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-center sm:px-5">
        <div className="flex min-w-0 flex-1 items-start gap-3">
          <span className={`mt-0.5 grid size-8 shrink-0 place-items-center rounded-full text-xs font-bold ${finished ? "bg-emerald-100 text-emerald-700" : t.done ? "bg-brand-100 text-brand-700" : "bg-slate-100 text-slate-500"}`}>
            {finished ? <CheckCircle2 className="size-4" /> : i + 1}
          </span>
          <div className="min-w-0 flex-1">
            <h3 className="font-medium text-slate-900">{label}</h3>
            <div className="mt-1.5 flex items-center gap-3">
              <Progress value={tp} tone={finished ? "green" : "brand"} className="max-w-48 flex-1" />
              <span className="text-xs whitespace-nowrap text-slate-500">{t.done}/{t.total} câu{t.done > 0 ? ` · đúng ${Math.round((t.correctCount / t.done) * 100)}%` : ""}</span>
            </div>
          </div>
        </div>
        {t.inProgressId ? (
          <Link href={`/attempts/${t.inProgressId}`} className="btn btn-sm bg-amber-500 hover:bg-amber-600 sm:w-28">Tiếp tục <ArrowRight className="size-4" /></Link>
        ) : (
          <button className={`${t.done > 0 ? "btn-secondary" : "btn"} btn-sm sm:w-28`} disabled={busy !== null} onClick={() => start(t.id, { mode: "practice", topicId: t.id })}>
            {busy === t.id ? "Đang mở…" : t.done > 0 ? "Luyện lại" : <><PlayCircle className="size-4" />Bắt đầu</>}
          </button>
        )}
      </li>
    );
  };

  return (
    <div>
      <nav className="mb-3 flex flex-wrap items-center gap-1 text-sm text-slate-500" aria-label="Đường dẫn">
        <Link href={`/lop/${grade}/chuyen-de`} className="hover:text-brand-700">Lớp {grade}</Link>
        <ChevronRight className="size-3.5" />
        <Link href={`/lop/${grade}/chuyen-de`} className="hover:text-brand-700">Luyện chuyên đề</Link>
        <ChevronRight className="size-3.5" />
        <span className="font-medium text-slate-800">{data.chapter.name.replace(/\..*$/, "")}</span>
      </nav>

      <div className="card mb-6 p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <p className="text-xs font-semibold tracking-wide text-brand-600 uppercase">Vật lí {grade}</p>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">{data.chapter.name}</h1>
            <p className="mt-1 text-sm text-slate-500">{data.topics.length} chuyên đề · {total} câu. Trả lời xong bấm “Kiểm tra” để xem đáp án và lời giải ngay.</p>
          </div>
          {data.totalQuestions > 0 && (
            <div className="flex items-center gap-2">
              <select aria-label="Số câu ngẫu nhiên" className="input w-auto py-2 text-sm" value={mixCount} onChange={(e) => setMixCount(Number(e.target.value))}>
                {[5, 10, 20, 30].map((n) => <option key={n} value={n}>{n} câu</option>)}
              </select>
              <button className="btn-secondary" disabled={busy !== null} onClick={() => start("mix", { mode: "practice", chapterId: data.chapter.id, count: mixCount })}>
                <Shuffle className="size-4" />{busy === "mix" ? "Đang mở…" : "Trộn ngẫu nhiên"}
              </button>
            </div>
          )}
        </div>
        {total > 0 && (
          <div className="mt-5 flex items-center gap-3">
            <Progress value={pct} className="flex-1" tone={pct === 100 ? "green" : "brand"} />
            <span className="text-sm font-medium whitespace-nowrap text-slate-600">Đã làm {done}/{total} câu ({pct}%)</span>
          </div>
        )}
      </div>
      {error && <p className="mb-4 rounded-lg bg-rose-50 px-4 py-3 text-sm text-rose-700" role="alert">{error}</p>}

      {data.topics.length === 0 ? (
        <EmptyState icon={BookOpen} title="Chương này chưa có chuyên đề" description="Nội dung đang được cập nhật." />
      ) : (
        <>
          {kinds.length > 1 && (
            <div className="mb-4 inline-flex rounded-xl bg-slate-100 p-1" role="tablist" aria-label="Loại câu hỏi">
              {kinds.map((k) => (
                <button key={k.key} role="tab" aria-selected={kind === k.key} onClick={() => setKind(k.key)}
                  className={`rounded-lg px-4 py-1.5 text-sm font-semibold transition ${kind === k.key ? "bg-white text-brand-700 shadow-sm" : "text-slate-500 hover:text-slate-800"}`}>
                  {k.label} <span className="font-normal text-slate-400">{data.topics.filter((t) => t.kind === k.key).length}</span>
                </button>
              ))}
            </div>
          )}
          <div className="space-y-3">
            {groups.map((g, gi) => {
              if (!g.lesson) return <ol key={g.items[0]!.id} className="card divide-y divide-slate-100 overflow-hidden p-0">{g.items.map((t, i) => row(t, i, t.section))}</ol>;
              const gTotal = sum(g.items, (t) => t.total), gDone = sum(g.items, (t) => t.done);
              const finished = g.items.every(isDone);
              const m = g.lesson.match(/^Bài\s*(\d+)\.\s*(.*)$/);
              return (
                <details key={g.lesson} open={gi === openIdx} className="group card overflow-hidden p-0">
                  <summary className="flex cursor-pointer list-none items-center gap-4 px-4 py-4 hover:bg-slate-50 sm:px-5">
                    <span className={`grid size-11 shrink-0 place-items-center rounded-xl text-sm font-bold ${finished ? "bg-emerald-100 text-emerald-700" : "bg-brand-50 text-brand-700"}`}>
                      {finished ? <CheckCircle2 className="size-5" /> : <span className="text-center leading-tight"><span className="block text-[10px] font-semibold uppercase">Bài</span>{m?.[1]}</span>}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block font-semibold text-slate-900">{m?.[2] ?? g.lesson}</span>
                      <span className="mt-1.5 flex items-center gap-3">
                        <Progress value={gTotal ? (gDone / gTotal) * 100 : 0} tone={finished ? "green" : "brand"} className="max-w-40 flex-1" />
                        <span className="text-xs whitespace-nowrap text-slate-500">{g.items.length} chuyên đề · {gDone}/{gTotal} câu</span>
                      </span>
                    </span>
                    {g.items.some((t) => t.inProgressId) && <span className="hidden rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-700 sm:inline">Đang làm</span>}
                    <ChevronDown className="size-5 shrink-0 text-slate-400 transition group-open:rotate-180" />
                  </summary>
                  <ol className="divide-y divide-slate-100 border-t border-slate-100 bg-slate-50/40">{g.items.map((t, i) => row(t, i, t.section))}</ol>
                </details>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}
