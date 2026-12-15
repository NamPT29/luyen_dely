import type { Metadata } from "next";
import Link from "next/link";
import { ChevronRight, History } from "lucide-react";
import { pageUser } from "@/lib/pages";
import { ctx } from "@/lib/server";
import { listAttempts } from "@/services/attempts";
import { Badge, EmptyState, PageHeader, fmt, to10 } from "@/components/ui";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Lịch sử làm bài" };

function dur(a: { startedAt: Date; submittedAt: Date | null }) {
  if (!a.submittedAt) return "–";
  const m = Math.round((a.submittedAt.getTime() - a.startedAt.getTime()) / 60000);
  return m < 1 ? "< 1 phút" : `${m} phút`;
}

export default async function Page() {
  const u = await pageUser();
  const rows = await listAttempts(ctx(), u.id);
  return (
    <div>
      <PageHeader title="Lịch sử làm bài" description="Toàn bộ bài thi thử và lượt luyện tập của bạn." />
      {rows.length === 0 ? (
        <EmptyState icon={History} title="Chưa có bài nào" description="Bắt đầu một đề thi thử hoặc luyện theo chương, kết quả sẽ hiện ở đây." action={{ href: "/", label: "Bắt đầu luyện" }} />
      ) : (
        <div className="card overflow-hidden">
          <table className="w-full text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-left text-xs font-semibold tracking-wide text-slate-500 uppercase">
              <tr>
                <th className="px-4 py-3">Bài làm</th>
                <th className="hidden px-4 py-3 md:table-cell">Thời gian</th>
                <th className="hidden px-4 py-3 sm:table-cell">Làm trong</th>
                <th className="px-4 py-3 text-right">Điểm</th>
                <th className="w-10" />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map((r) => {
                const s10 = to10(r.score, r.maxScore);
                return (
                  <tr key={r.id} className="group hover:bg-slate-50">
                    <td className="px-4 py-3">
                      <Link href={`/attempts/${r.id}`} className="block">
                        <div className="flex items-center gap-2">
                          <Badge tone={r.mode === "exam" ? "brand" : "violet"}>{r.mode === "exam" ? "Thi thử" : "Luyện tập"}</Badge>
                          <span className="font-medium text-slate-900">{r.examTitle ?? r.chapterName ?? "Luyện lại câu sai"}</span>
                        </div>
                        <p className="mt-0.5 text-xs text-slate-500">{r.questionCount} câu{r.autoSubmitted ? " · tự nộp khi hết giờ" : ""}</p>
                      </Link>
                    </td>
                    <td className="hidden px-4 py-3 text-slate-600 md:table-cell">{r.startedAt.toLocaleString("vi-VN", { dateStyle: "short", timeStyle: "short" })}</td>
                    <td className="hidden px-4 py-3 text-slate-600 sm:table-cell">{dur(r)}</td>
                    <td className="px-4 py-3 text-right">
                      {r.status === "submitted"
                        ? <><span className={`text-base font-bold ${s10 != null && s10 >= 8 ? "text-emerald-600" : s10 != null && s10 < 5 ? "text-rose-600" : "text-slate-900"}`}>{fmt(s10, 1)}</span><span className="text-xs text-slate-400">/10</span></>
                        : <Badge tone="amber">Đang làm</Badge>}
                    </td>
                    <td className="pr-3"><Link href={`/attempts/${r.id}`} aria-label="Xem bài"><ChevronRight className="size-4 text-slate-300 group-hover:text-slate-500" /></Link></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
