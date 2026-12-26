"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ArrowRight, BookMarked, BookOpen, CheckCircle2, Clock, FileText, Play, RotateCcw, Target, Trophy } from "lucide-react";
import type { StudentDashboard } from "@/services/dashboard";
import { Badge, LEVEL_LABEL, Progress, StatCard, fmt } from "./ui";
import { GRADES } from "@/db/chapters";

function splitChapter(name: string) {
  const m = name.match(/^(Chương\s+\d+)\.?\s*(.*)$/);
  return m ? { label: m[1]!, title: m[2]! } : { label: "", title: name };
}

function useStart() {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState("");
  const start = async (key: string, body: object) => {
    setBusy(key); setError("");
    const res = await fetch("/api/attempts", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    const j = await res.json().catch(() => ({}));
    if (res.ok) router.push(`/attempts/${j.id}`);
    else { setError(j.error ?? "Có lỗi xảy ra"); setBusy(null); }
  };
  return { start, busy, error };
}

export function Dashboard({ name, data }: { name: string; data: StudentDashboard }) {
  const { start, busy, error } = useStart();
  const [count, setCount] = useState(10);
  const [levels, setLevels] = useState<number[]>([]);
  const s = data.stats;
  // Lop 10 / 11 / 12: mac dinh lop dau tien da co cau hoi
  const gradeTotal = (g: number) => data.chapters.filter((c) => c.grade === g).reduce((n, c) => n + c.total, 0);
  const [grade, setGrade] = useState<number>(GRADES.find((g) => gradeTotal(g) > 0) ?? 10);
  const shown = data.chapters.filter((c) => c.grade === grade);

  return (
    <div className="space-y-10">
      <section>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">Xin chào, {name}</h1>
        <p className="mt-1 text-sm text-slate-500">Chọn một đề thi thử hoặc luyện theo chương để bắt đầu.</p>
        {error && <p className="mt-4 rounded-lg bg-rose-50 px-4 py-3 text-sm text-rose-700" role="alert">{error}</p>}

        {data.inProgress.length > 0 && (
          <div className="mt-6 space-y-2">
            {data.inProgress.slice(0, 3).map((a) => (
              <div key={a.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-5 py-4">
                <div className="flex items-center gap-3">
                  <Clock className="size-5 text-amber-600" />
                  <div>
                    <p className="font-medium text-slate-900">Bạn đang làm dở: {a.title}</p>
                    <p className="text-sm text-amber-700">{a.mode === "exam" ? "Đồng hồ vẫn đang chạy, bài sẽ tự nộp khi hết giờ." : "Câu trả lời đã được lưu."}</p>
                  </div>
                </div>
                <Link href={`/attempts/${a.id}`} className="btn">Tiếp tục <ArrowRight className="size-4" /></Link>
              </div>
            ))}
          </div>
        )}

        <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard icon={CheckCircle2} label="Bài đã hoàn thành" value={s.attemptsDone} tone="brand" />
          <StatCard icon={Target} label="Câu đã làm" value={s.questionsDone} hint={s.correctRate == null ? "Chưa có dữ liệu" : `Tỉ lệ đúng ${s.correctRate}%`} tone="green" />
          <StatCard icon={Trophy} label="Điểm TB thi thử" value={s.avgExamScore10 == null ? "–" : <>{fmt(s.avgExamScore10, 1)}<span className="text-base font-medium text-slate-400">/10</span></>} tone="violet" />
          <Link href="/wrong" className="block rounded-xl transition hover:ring-2 hover:ring-rose-100">
            <StatCard icon={BookMarked} label="Câu cần ôn lại" value={s.wrongCount} hint="Xem sổ câu sai →" tone="red" />
          </Link>
        </div>
      </section>

      <section>
        <div className="mb-4 flex items-end justify-between">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">Đề thi thử</h2>
            <p className="text-sm text-slate-500">Làm trong thời gian giới hạn, xem đáp án sau khi nộp.</p>
          </div>
        </div>
        {data.exams.length === 0 ? (
          <div className="card flex items-center gap-4 p-6 text-sm text-slate-500"><FileText className="size-5 text-slate-400" />Chưa có đề thi nào được công bố.</div>
        ) : (
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {data.exams.map((e) => (
              <div key={e.id} className="card flex flex-col p-5">
                <div className="flex items-start justify-between gap-3">
                  <div className="rounded-lg bg-brand-50 p-2 text-brand-600"><FileText className="size-5" /></div>
                  {e.best10 != null && <Badge tone="green"><Trophy className="size-3" />Cao nhất {fmt(e.best10, 1)}</Badge>}
                </div>
                <h3 className="mt-4 font-semibold text-slate-900">{e.title}</h3>
                <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm text-slate-500">
                  <span className="flex items-center gap-1"><FileText className="size-4" />{e.questionCount} câu</span>
                  <span className="flex items-center gap-1"><Clock className="size-4" />{e.durationMinutes} phút</span>
                  {e.attempts > 0 && <span className="flex items-center gap-1"><RotateCcw className="size-4" />{e.attempts} lần</span>}
                </div>
                <div className="mt-5 flex-1" />
                {e.inProgressId ? (
                  <Link href={`/attempts/${e.inProgressId}`} className="btn w-full bg-amber-500 hover:bg-amber-600">Tiếp tục làm bài</Link>
                ) : (
                  <button className="btn w-full" disabled={busy !== null} onClick={() => start(`exam-${e.id}`, { mode: "exam", examId: e.id })}>
                    <Play className="size-4" />{busy === `exam-${e.id}` ? "Đang mở…" : e.attempts > 0 ? "Làm lại" : "Bắt đầu làm bài"}
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </section>

      <section>
        <div className="mb-4 flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">Luyện theo chương</h2>
            <p className="text-sm text-slate-500">Trả lời xong bấm “Kiểm tra” để xem đáp án và lời giải ngay.</p>
            <div className="mt-3 inline-flex rounded-lg bg-slate-100 p-1" role="tablist" aria-label="Chọn lớp">
              {GRADES.map((g) => (
                <button key={g} role="tab" aria-selected={grade === g} onClick={() => setGrade(g)}
                  className={`rounded-md px-4 py-1.5 text-sm font-semibold transition ${grade === g ? "bg-white text-brand-700 shadow-sm" : "text-slate-500 hover:text-slate-800"}`}>
                  Lớp {g}{gradeTotal(g) ? <span className="ml-1.5 text-xs font-normal text-slate-400">{gradeTotal(g)}</span> : null}
                </button>
              ))}
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm text-slate-500">Mức độ:</span>
            {[1, 2, 3, 4].map((l) => {
              const on = levels.includes(l);
              return (
                <button key={l} aria-pressed={on} onClick={() => setLevels(on ? levels.filter((x) => x !== l) : [...levels, l].sort())}
                  className={`rounded-full border px-3 py-1 text-xs font-medium transition ${on ? "border-brand-600 bg-brand-600 text-white" : "border-slate-300 bg-white text-slate-600 hover:border-slate-400"}`}>
                  {LEVEL_LABEL[l]}
                </button>
              );
            })}
            <select aria-label="Số câu" className="input w-auto py-1 text-xs" value={count} onChange={(e) => setCount(Number(e.target.value))}>
              {[5, 10, 20, 30].map((n) => <option key={n} value={n}>{n} câu</option>)}
            </select>
          </div>
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {shown.map((c) => {
            const { label, title } = splitChapter(c.name);
            const pct = c.total ? (c.done / c.total) * 100 : 0;
            const key = `ch-${c.id}`;
            return (
              <div key={c.id} className="card flex flex-col p-5">
                <p className="text-xs font-semibold tracking-wide text-brand-600 uppercase">{label}</p>
                <h3 className="mt-1 font-semibold text-slate-900"><Link href={`/chapters/${c.id}`} className="hover:text-brand-700">{title}</Link></h3>
                <div className="mt-4 flex items-center justify-between text-xs text-slate-500">
                  <span>Đã làm {c.done}/{c.total} câu</span>
                  {c.done > 0 && <span>Đúng {Math.round((c.correctCount / c.done) * 100)}%</span>}
                </div>
                <Progress value={pct} className="mt-1.5" tone={c.total > 0 && c.correctCount >= c.total ? "green" : "brand"} />
                <div className="mt-5 flex-1" />
                <div className="flex gap-2">
                  {c.topics > 0 && <Link href={`/chapters/${c.id}`} className="btn flex-1"><BookOpen className="size-4" />{c.topics} chuyên đề</Link>}
                  <button className={`${c.topics > 0 ? "btn-secondary" : "btn-secondary w-full"} flex-1`} disabled={c.total === 0 || busy !== null} title="Chọn ngẫu nhiên theo số câu và mức độ đã chọn"
                    onClick={() => start(key, { mode: "practice", chapterId: c.id, count, ...(levels.length ? { levels } : {}) })}>
                    {c.total === 0 ? "Chưa có câu hỏi" : busy === key ? "Đang mở…" : c.topics > 0 ? <>Ngẫu nhiên</> : <>Luyện ngay <ArrowRight className="size-4" /></>}
                  </button>
                </div>
              </div>
            );
          })}
          {s.wrongCount > 0 && (
            <div className="card flex flex-col border-rose-200 bg-rose-50/50 p-5">
              <p className="text-xs font-semibold tracking-wide text-rose-600 uppercase">Ôn tập</p>
              <h3 className="mt-1 font-semibold text-slate-900">Luyện lại câu đã sai</h3>
              <p className="mt-2 text-sm text-slate-500">{s.wrongCount} câu trong sổ câu sai. Làm đúng thì câu sẽ được gạch khỏi sổ.</p>
              <div className="mt-5 flex-1" />
              <button className="btn-danger w-full" disabled={busy !== null} onClick={() => start("wrong", { mode: "practice", onlyWrong: true, count })}>
                <RotateCcw className="size-4" />{busy === "wrong" ? "Đang mở…" : "Luyện lại"}
              </button>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
