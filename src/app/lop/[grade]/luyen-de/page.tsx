import type { Metadata } from "next";
import Link from "next/link";
import { ClipboardList, Hourglass } from "lucide-react";
import { pageUser } from "@/lib/pages";
import { ctx } from "@/lib/server";
import { TERMS, shortExamTitle } from "@/lib/terms";
import { studentDashboard } from "@/services/dashboard";
import { EmptyState } from "@/components/ui";
import { ExamCard } from "@/components/student/ExamCard";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Luyện đề" };

const SECTIONS = [...TERMS.map((t) => ({ key: t.key as string, label: t.label, short: t.short })), { key: "khac", label: "Đề khác", short: "Đề khác" }];

export default async function Page({ params, searchParams }: { params: Promise<{ grade: string }>; searchParams: Promise<{ ky?: string }> }) {
  const u = await pageUser();
  const grade = Number((await params).grade);
  const ky = (await searchParams).ky ?? "";
  const data = await studentDashboard(ctx(), u.id);
  // de chua gan lop hien o moi lop (muc "De khac") cho den khi giao vien gan lop
  const exams = data.exams.filter((e) => e.grade === grade || e.grade == null)
    .map((e) => ({ ...e, section: e.grade == null || !e.term ? "khac" : e.term, short: shortExamTitle(e.title) }))
    .sort((a, b) => a.title.localeCompare(b.title, "vi", { numeric: true }));
  const count = (k: string) => exams.filter((e) => e.section === k).length;
  const shown = SECTIONS.filter((s) => (ky ? s.key === ky : count(s.key) > 0 || s.key !== "khac"));

  if (exams.length === 0) {
    return <EmptyState icon={ClipboardList} title={`Lớp ${grade} chưa có đề thi`} description="Đề thi đang được cập nhật. Trong lúc chờ, bạn có thể luyện theo chuyên đề." action={{ href: `/lop/${grade}/chuyen-de`, label: "Luyện chuyên đề" }} />;
  }
  return (
    <div>
      <nav className="-mx-4 mb-6 flex gap-2 overflow-x-auto px-4 pb-1" aria-label="Lọc theo kì thi">
        {[{ key: "", short: "Tất cả", n: exams.length }, ...SECTIONS.filter((s) => s.key !== "khac" || count("khac") > 0).map((s) => ({ key: s.key, short: s.short, n: count(s.key) }))].map((c) => {
          const on = ky === c.key;
          return (
            <Link key={c.key || "all"} href={c.key ? `?ky=${c.key}` : "?"} scroll={false} aria-current={on ? "page" : undefined}
              className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-4 py-1.5 text-sm font-medium transition ${on ? "border-brand-600 bg-brand-600 text-white" : "border-slate-200 bg-white text-slate-600 hover:border-slate-300"}`}>
              {c.short}<span className={`rounded-full px-1.5 text-xs ${on ? "bg-white/20" : "bg-slate-100 text-slate-500"}`}>{c.n}</span>
            </Link>
          );
        })}
      </nav>

      <div className="space-y-10">
        {shown.map((s) => {
          const list = exams.filter((e) => e.section === s.key);
          return (
            <section key={s.key} aria-labelledby={`sec-${s.key}`}>
              <div className="mb-3 flex items-baseline gap-3">
                <h2 id={`sec-${s.key}`} className="text-lg font-semibold text-slate-900">{s.label}</h2>
                <span className="text-sm text-slate-500">{list.length ? `${list.length} đề` : ""}</span>
              </div>
              {list.length === 0 ? (
                <div className="flex items-center gap-3 rounded-xl border border-dashed border-slate-300 bg-white/60 px-5 py-4 text-sm text-slate-500">
                  <Hourglass className="size-4 text-slate-400" />Đề {s.label.toLowerCase()} đang được cập nhật.
                </div>
              ) : (
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {list.map((e, i) => <ExamCard key={e.id} index={i} e={{ id: e.id, title: e.title, short: e.short, durationMinutes: e.durationMinutes, questionCount: e.questionCount, attempts: e.attempts, best10: e.best10, last10: e.last10, inProgressId: e.inProgressId, lastSubmittedId: e.lastSubmittedId }} />)}
                </div>
              )}
            </section>
          );
        })}
      </div>
    </div>
  );
}
