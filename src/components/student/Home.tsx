import Link from "next/link";
import { AlarmClock, ArrowRight, BookMarked, ChevronDown, ChevronRight, ClipboardList, Layers, RotateCcw, Sparkles } from "lucide-react";
import type { GradeCounts, StudentDashboard } from "@/services/dashboard";
import { shortExamTitle, termLabel } from "@/lib/terms";
import { fmt } from "../ui";
import { StartButton } from "./StartButton";

const GRADE_STYLE: Record<number, { card: string; num: string }> = {
  10: { card: "from-sky-500 to-blue-600", num: "text-sky-100" },
  11: { card: "from-violet-500 to-indigo-600", num: "text-violet-100" },
  12: { card: "from-emerald-500 to-teal-600", num: "text-emerald-100" },
};

export function Home({ name, data, counts, grade }: { name: string; data: StudentDashboard; counts: GradeCounts; grade: number }) {
  const s = data.stats;
  const first = name.trim().split(/\s+/).pop() ?? name;
  const newest = data.exams.filter((e) => e.grade === grade).slice(0, 3);

  return (
    <div className="space-y-8">
      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-brand-600 via-brand-700 to-indigo-800 p-6 text-white shadow-lg sm:p-8">
        <div className="pointer-events-none absolute -top-16 -right-10 size-64 rounded-full bg-white/10 blur-2xl" aria-hidden />
        <div className="pointer-events-none absolute -bottom-24 left-1/3 size-72 rounded-full bg-indigo-400/20 blur-3xl" aria-hidden />
        <div className="relative flex flex-wrap items-end justify-between gap-6">
          <div>
            <p className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-medium"><Sparkles className="size-3.5" />Lớp {grade}</p>
            <h1 className="mt-3 text-2xl font-bold tracking-tight sm:text-3xl">Chào {first}!</h1>
            <p className="mt-1 text-brand-100">Hôm nay mình luyện gì nào?</p>
            <div className="mt-5 flex flex-wrap gap-2">
              <Link href={`/lop/${grade}/chuyen-de`} className="inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2.5 text-sm font-semibold text-brand-700 shadow-sm transition hover:bg-brand-50"><Layers className="size-4" />Luyện chuyên đề</Link>
              <Link href={`/lop/${grade}/luyen-de`} className="inline-flex items-center gap-2 rounded-xl bg-white/15 px-4 py-2.5 text-sm font-semibold text-white ring-1 ring-white/30 transition hover:bg-white/25"><ClipboardList className="size-4" />Luyện đề</Link>
            </div>
          </div>
          <dl className="grid grid-cols-3 gap-2 text-center sm:gap-3">
            {[
              ["Bài đã làm", String(s.attemptsDone)],
              ["Tỉ lệ đúng", s.correctRate == null ? "–" : `${s.correctRate}%`],
              ["Điểm TB thi", s.avgExamScore10 == null ? "–" : fmt(s.avgExamScore10, 1)],
            ].map(([k, v]) => (
              <div key={k} className="min-w-24 rounded-2xl bg-white/10 px-3 py-3 ring-1 ring-white/15 backdrop-blur">
                <dd className="text-2xl font-bold tabular-nums">{v}</dd>
                <dt className="mt-0.5 text-xs text-brand-100">{k}</dt>
              </div>
            ))}
          </dl>
        </div>
      </section>

      {data.inProgress.length > 0 && (
        <details className="group/dl">
          <summary className="inline-flex cursor-pointer list-none items-center gap-2 rounded-full border border-amber-300 bg-amber-50 px-4 py-2 text-sm font-semibold text-amber-800 shadow-sm transition select-none hover:bg-amber-100 [&::-webkit-details-marker]:hidden">
            <AlarmClock className="size-4" />
            Bài đang làm dở
            <span className="grid min-w-5 place-items-center rounded-full bg-amber-500 px-1.5 text-xs text-white">{data.inProgress.length}</span>
            <ChevronDown className="size-4 transition group-open/dl:rotate-180" />
          </summary>
          <div className="mt-3 grid gap-3 md:grid-cols-2">
            {data.inProgress.map((a) => (
              <Link key={a.id} href={`/attempts/${a.id}`} className="group card flex min-w-0 items-center gap-4 border-amber-200 bg-amber-50/60 p-4 transition hover:shadow-md">
                <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-amber-100 text-amber-700">{a.mode === "exam" ? <AlarmClock className="size-5" /> : <Layers className="size-5" />}</span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold text-slate-900">{a.title}</span>
                  <span className="text-xs text-amber-700">{a.mode === "exam" ? "Đồng hồ vẫn chạy, hết giờ bài tự nộp" : "Câu trả lời đã được lưu"}</span>
                </span>
                <span className="inline-flex items-center gap-1 text-sm font-semibold text-amber-700">Tiếp tục<ArrowRight className="size-4 transition group-hover:translate-x-0.5" /></span>
              </Link>
            ))}
          </div>
        </details>
      )}

      <section aria-labelledby="chon-lop">
        <div className="mb-3 flex items-baseline justify-between">
          <h2 id="chon-lop" className="text-lg font-semibold text-slate-900">Chọn lớp</h2>
          <span className="hidden text-sm text-slate-500 sm:inline">Mỗi lớp có luyện chuyên đề và luyện đề</span>
        </div>
        <div className="grid gap-4 md:grid-cols-3">
          {counts.map((c) => {
            const st = GRADE_STYLE[c.grade] ?? GRADE_STYLE[10]!;
            const empty = c.questions === 0 && c.exams === 0;
            return (
              <div key={c.grade} className={`card overflow-hidden p-0 ${c.grade === grade ? "ring-2 ring-brand-500" : ""}`}>
                <Link href={`/lop/${c.grade}/chuyen-de`} className={`relative block bg-gradient-to-br ${st.card} px-5 py-4 text-white`}>
                  <span className={`absolute -top-3 right-3 text-7xl font-black opacity-30 ${st.num}`} aria-hidden>{c.grade}</span>
                  <span className="text-xs font-medium text-white/80">Vật lí</span>
                  <span className="block text-xl font-bold">Lớp {c.grade}</span>
                  {c.grade === grade && <span className="mt-1 inline-block rounded-full bg-white/20 px-2 py-0.5 text-[11px] font-medium">Lớp của bạn</span>}
                </Link>
                {empty ? (
                  <p className="px-5 py-5 text-sm text-slate-400">Nội dung đang được cập nhật</p>
                ) : (
                  <div className="divide-y divide-slate-100">
                    <Link href={`/lop/${c.grade}/chuyen-de`} className="group flex items-center gap-3 px-5 py-3 hover:bg-slate-50">
                      <Layers className="size-5 text-brand-600" />
                      <span className="flex-1"><span className="block text-sm font-semibold text-slate-800">Luyện chuyên đề</span><span className="text-xs text-slate-500">{c.chapters} chương · {c.topics} chuyên đề · {c.questions} câu</span></span>
                      <ChevronRight className="size-4 text-slate-300 group-hover:text-brand-600" />
                    </Link>
                    <Link href={`/lop/${c.grade}/luyen-de`} className="group flex items-center gap-3 px-5 py-3 hover:bg-slate-50">
                      <ClipboardList className="size-5 text-violet-600" />
                      <span className="flex-1"><span className="block text-sm font-semibold text-slate-800">Luyện đề</span><span className="text-xs text-slate-500">{c.exams ? `${c.exams} đề thi` : "Đang cập nhật"}</span></span>
                      <ChevronRight className="size-4 text-slate-300 group-hover:text-brand-600" />
                    </Link>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_360px]">
        <section className="card p-5" aria-labelledby="de-moi">
          <div className="mb-3 flex items-center justify-between">
            <h2 id="de-moi" className="font-semibold text-slate-900">Đề mới · Lớp {grade}</h2>
            <Link href={`/lop/${grade}/luyen-de`} className="link text-sm">Xem tất cả</Link>
          </div>
          {newest.length === 0 ? <p className="py-4 text-sm text-slate-500">Chưa có đề thi cho lớp {grade}.</p> : (
            <ul className="divide-y divide-slate-100">
              {newest.map((e) => (
                <li key={e.id}>
                  <Link href={`/lop/${grade}/luyen-de${e.term ? `?ky=${e.term}` : ""}`} className="group flex items-center gap-3 py-3">
                    <span className="grid size-10 place-items-center rounded-lg bg-violet-50 text-violet-700"><ClipboardList className="size-5" /></span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-semibold text-slate-800 group-hover:text-brand-700">{termLabel(e.term)} · {shortExamTitle(e.title)}</span>
                      <span className="text-xs text-slate-500">{e.questionCount} câu · {e.durationMinutes} phút{e.best10 != null ? ` · cao nhất ${fmt(e.best10, 1)}` : ""}</span>
                    </span>
                    <ChevronRight className="size-4 text-slate-300 group-hover:text-brand-600" />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
        <section className="card flex flex-col border-rose-200 bg-gradient-to-br from-rose-50 to-white p-5" aria-labelledby="cau-sai">
          <div className="flex items-center gap-2 text-rose-700"><BookMarked className="size-5" /><h2 id="cau-sai" className="font-semibold">Sổ câu sai</h2></div>
          <p className="mt-2 flex-1 text-sm text-slate-600">
            {s.wrongCount > 0 ? <><b className="text-2xl text-slate-900">{s.wrongCount}</b> câu cần ôn lại. Làm đúng thì câu được gạch khỏi sổ.</> : "Chưa có câu sai nào. Câu làm sai sẽ tự được lưu ở đây để ôn lại."}
          </p>
          <div className="mt-4 flex gap-2">
            {s.wrongCount > 0 && <StartButton body={{ mode: "practice", onlyWrong: true, count: 10 }} className="btn-danger flex-1"><RotateCcw className="size-4" />Luyện lại 10 câu</StartButton>}
            <Link href="/wrong" className="btn-secondary flex-1">Mở sổ</Link>
          </div>
        </section>
      </div>
    </div>
  );
}
