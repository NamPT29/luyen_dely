import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, BookMarked, CheckCircle2, ChevronRight, Layers, RotateCcw } from "lucide-react";
import { pageUser } from "@/lib/pages";
import { ctx } from "@/lib/server";
import { studentDashboard } from "@/services/dashboard";
import { EmptyState, Progress } from "@/components/ui";
import { StartButton } from "@/components/student/StartButton";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Luyện chuyên đề" };

function splitChapter(name: string) {
  const m = name.match(/^Chương\s+(\d+)\.?\s*(.*)$/);
  return m ? { no: m[1]!, title: m[2]! } : { no: "", title: name };
}

export default async function Page({ params }: { params: Promise<{ grade: string }> }) {
  const u = await pageUser();
  const grade = Number((await params).grade);
  const data = await studentDashboard(ctx(), u.id);
  const chapters = data.chapters.filter((c) => c.grade === grade);
  const ready = chapters.filter((c) => c.total > 0);

  if (ready.length === 0) {
    return <EmptyState icon={Layers} title={`Lớp ${grade} chưa có chuyên đề`} description="Nội dung đang được cập nhật. Bạn có thể chọn lớp khác ở phía trên." />;
  }
  return (
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_300px]">
      <ol className="space-y-3">
        {chapters.map((c) => {
          const { no, title } = splitChapter(c.name);
          const pct = c.total ? Math.round((c.done / c.total) * 100) : 0;
          const finished = c.total > 0 && c.correctCount >= c.total;
          const body = (
            <>
              <span className={`grid size-12 shrink-0 place-items-center rounded-xl text-lg font-bold ${c.total === 0 ? "bg-slate-100 text-slate-400" : finished ? "bg-emerald-100 text-emerald-700" : "bg-brand-50 text-brand-700"}`}>
                {finished ? <CheckCircle2 className="size-6" /> : no}
              </span>
              <span className="min-w-0 flex-1">
                <span className="text-xs font-semibold tracking-wide text-slate-400 uppercase">Chương {no}</span>
                <span className={`block truncate font-semibold ${c.total ? "text-slate-900 group-hover:text-brand-700" : "text-slate-400"}`}>{title}</span>
                {c.total > 0 ? (
                  <span className="mt-2 flex items-center gap-3">
                    <Progress value={pct} tone={finished ? "green" : "brand"} className="max-w-56 flex-1" />
                    <span className="text-xs whitespace-nowrap text-slate-500">{c.topics} chuyên đề · {c.total} câu{c.done ? ` · đã làm ${pct}%` : ""}</span>
                  </span>
                ) : <span className="mt-1 block text-xs text-slate-400">Đang cập nhật</span>}
              </span>
              {c.total > 0 && <ChevronRight className="size-5 shrink-0 text-slate-300 transition group-hover:translate-x-0.5 group-hover:text-brand-600" />}
            </>
          );
          return (
            <li key={c.id}>
              {c.total > 0
                ? <Link href={`/chapters/${c.id}`} className="group card flex items-center gap-4 p-4 transition hover:border-brand-200 hover:shadow-md sm:p-5">{body}</Link>
                : <div className="card flex items-center gap-4 border-dashed p-4 opacity-70 sm:p-5">{body}</div>}
            </li>
          );
        })}
      </ol>

      <aside className="space-y-4 lg:sticky lg:top-24">
        <div className="card p-5">
          <h2 className="font-semibold text-slate-900">Cách luyện hiệu quả</h2>
          <ol className="mt-3 space-y-2.5 text-sm text-slate-600">
            {["Chọn chương, làm lần lượt từng chuyên đề từ dễ đến khó.", "Trả lời xong bấm “Kiểm tra” để xem đáp án và lời giải ngay.", "Câu làm sai tự vào Sổ câu sai để ôn lại sau."].map((t, i) => (
              <li key={i} className="flex gap-2.5"><span className="grid size-5 shrink-0 place-items-center rounded-full bg-brand-50 text-xs font-bold text-brand-700">{i + 1}</span>{t}</li>
            ))}
          </ol>
        </div>
        {data.stats.wrongCount > 0 && (
          <div className="card border-rose-200 bg-gradient-to-br from-rose-50 to-white p-5">
            <div className="flex items-center gap-2 text-rose-700"><BookMarked className="size-5" /><h2 className="font-semibold">Sổ câu sai</h2></div>
            <p className="mt-2 text-sm text-slate-600"><b className="text-slate-900">{data.stats.wrongCount}</b> câu cần ôn lại. Làm đúng thì câu được gạch khỏi sổ.</p>
            <div className="mt-4 flex gap-2">
              <StartButton body={{ mode: "practice", onlyWrong: true, count: 10 }} className="btn-danger flex-1"><RotateCcw className="size-4" />Luyện 10 câu</StartButton>
              <Link href="/wrong" className="btn-secondary">Xem <ArrowRight className="size-4" /></Link>
            </div>
          </div>
        )}
      </aside>
    </div>
  );
}
