import type { Metadata } from "next";
import Link from "next/link";
import { FileQuestion, Pencil, Plus, Search, Upload } from "lucide-react";
import { pageAdmin } from "@/lib/pages";
import { ctx } from "@/lib/server";
import { listChapters, listQuestions, questionCounts } from "@/services/questions";
import { listTopics } from "@/services/topics";
import { QuestionImage } from "@/components/QuestionImage";
import { ActiveToggle } from "@/components/admin/ActiveToggle";
import { MathText } from "@/components/Math";
import { Badge, EmptyState, LEVEL_LABEL, LEVEL_TONE, PageHeader, StatCard, TYPE_LABEL, TYPE_TONE } from "@/components/ui";
import { CheckCircle2, EyeOff, Layers } from "lucide-react";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Ngân hàng câu hỏi" };

const PAGE = 30;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await pageAdmin();
  const sp = await searchParams;
  const f = { chapter: one(sp.chapter), level: one(sp.level), type: one(sp.type), status: one(sp.status), q: one(sp.q), page: Math.max(1, Number(one(sp.page)) || 1) };
  const c = ctx();
  const type = f.type === "mcq" || f.type === "tf" || f.type === "numeric" ? f.type : undefined;
  const [qs, chapters, counts, topics] = await Promise.all([
    listQuestions(c, {
      chapterId: f.chapter || undefined, level: f.level ? Number(f.level) : undefined, type,
      active: f.status === "active" ? true : f.status === "hidden" ? false : undefined,
      search: f.q || undefined, limit: PAGE + 1, offset: (f.page - 1) * PAGE,
    }),
    listChapters(c),
    questionCounts(c),
    listTopics(c),
  ]);
  const topicName = new Map(topics.map((t) => [t.id, (t.kind === "qualitative" ? "Định tính · " : "Định lượng · ") + t.title.replace(/^(Dạng [\d.]+)\..*$/, "$1")]));
  const name = new Map(chapters.map((x) => [x.id, x.name.replace(/^Chương\s+(\d+)\.\s*/, "C$1. ")]));
  const sum = (pred: (r: (typeof counts)[number]) => boolean) => counts.filter(pred).reduce((s, r) => s + r.n, 0);
  const hasMore = qs.length > PAGE;
  const href = (page: number) => `/admin?${new URLSearchParams({ ...Object.fromEntries(Object.entries(f).filter(([k, v]) => k !== "page" && v)), page: String(page) } as Record<string, string>)}`;
  const filtered = !!(f.chapter || f.level || f.type || f.status || f.q);

  return (
    <div>
      <PageHeader title="Ngân hàng câu hỏi" description="Thêm, sửa, ẩn câu hỏi. Câu bị ẩn không xuất hiện trong đề mới nhưng vẫn giữ trong bài đã làm."
        actions={<><Link href="/admin/import" className="btn-secondary"><Upload className="size-4" />Nhập câu hỏi</Link><Link href="/admin/questions/new" className="btn"><Plus className="size-4" />Thêm câu hỏi</Link></>} />

      <div className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard icon={Layers} label="Tổng số câu" value={sum(() => true)} />
        <StatCard icon={CheckCircle2} label="Đang dùng" value={sum((r) => r.active)} tone="green" />
        <StatCard icon={EyeOff} label="Đang ẩn" value={sum((r) => !r.active)} tone="slate" />
        <StatCard icon={FileQuestion} label="TN · Đ/S · Trả lời ngắn" tone="violet"
          value={<span className="text-xl">{sum((r) => r.active && r.type === "mcq")} · {sum((r) => r.active && r.type === "tf")} · {sum((r) => r.active && r.type === "numeric")}</span>} />
      </div>

      <form className="card mb-4 grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-[2fr_1.5fr_1fr_1fr_1fr_auto]" method="get">
        <div className="relative">
          <Search className="pointer-events-none absolute top-2.5 left-3 size-4 text-slate-400" />
          <input name="q" defaultValue={f.q} placeholder="Tìm trong đề bài…" className="input pl-9" aria-label="Tìm kiếm" />
        </div>
        <select name="chapter" defaultValue={f.chapter} className="input" aria-label="Chương">
          <option value="">Mọi chương</option>
          {chapters.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
        </select>
        <select name="type" defaultValue={f.type} className="input" aria-label="Dạng">
          <option value="">Mọi dạng</option>
          {Object.entries(TYPE_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
        <select name="level" defaultValue={f.level} className="input" aria-label="Mức độ">
          <option value="">Mọi mức</option>
          {[1, 2, 3, 4].map((l) => <option key={l} value={l}>{LEVEL_LABEL[l]}</option>)}
        </select>
        <select name="status" defaultValue={f.status} className="input" aria-label="Trạng thái">
          <option value="">Mọi trạng thái</option><option value="active">Đang dùng</option><option value="hidden">Đang ẩn</option>
        </select>
        <div className="flex gap-2">
          <button className="btn">Lọc</button>
          {filtered && <Link href="/admin" className="btn-ghost">Xoá lọc</Link>}
        </div>
      </form>

      {qs.length === 0 ? (
        <EmptyState icon={FileQuestion} title={filtered ? "Không có câu nào khớp bộ lọc" : "Chưa có câu hỏi"} description={filtered ? undefined : "Thêm từng câu hoặc nhập hàng loạt từ file Excel."}
          action={filtered ? undefined : { href: "/admin/import", label: "Nhập từ Excel" }} />
      ) : (
        <div className="card overflow-hidden">
          <table className="w-full text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-left text-xs font-semibold tracking-wide text-slate-500 uppercase">
              <tr><th className="px-4 py-3">Câu hỏi</th><th className="hidden px-4 py-3 lg:table-cell">Chương</th><th className="hidden px-4 py-3 md:table-cell">Phân loại</th><th className="px-4 py-3 text-right">Thao tác</th></tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {qs.slice(0, PAGE).map((q) => (
                <tr key={q.id} className={q.active ? "" : "bg-slate-50/70 text-slate-400"}>
                  <td className="max-w-xl px-4 py-3">
                    {q.topicId && <p className="mb-1 text-xs font-medium text-brand-700">{topicName.get(q.topicId)} · Câu {q.topicPosition}</p>}
                    {q.content.statement && <div className="line-clamp-2"><MathText text={q.content.statement} /></div>}
                    {q.content.image && <QuestionImage id={q.content.image} imgClassName="max-h-24 w-auto" compact />}
                    <div className="mt-1 flex flex-wrap gap-1.5 md:hidden"><Badge tone={TYPE_TONE[q.type]}>{TYPE_LABEL[q.type]}</Badge><Badge tone={LEVEL_TONE[q.level]}>{LEVEL_LABEL[q.level]}</Badge></div>
                  </td>
                  <td className="hidden px-4 py-3 whitespace-nowrap text-slate-600 lg:table-cell">{name.get(q.chapterId)}</td>
                  <td className="hidden px-4 py-3 md:table-cell">
                    <div className="flex flex-col items-start gap-1">
                      <Badge tone={TYPE_TONE[q.type]}>{TYPE_LABEL[q.type]}</Badge>
                      <Badge tone={LEVEL_TONE[q.level]}>{LEVEL_LABEL[q.level]}</Badge>
                      {!q.active && <Badge>Đang ẩn</Badge>}
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex justify-end gap-1">
                      <Link className="btn-ghost btn-sm" href={`/admin/questions/${q.id}`}><Pencil className="size-3.5" />Sửa</Link>
                      <ActiveToggle id={q.id} active={q.active} />
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="flex items-center justify-between border-t border-slate-100 px-4 py-3 text-sm text-slate-500">
            <span>Trang {f.page}</span>
            <div className="flex gap-2">
              {f.page > 1 && <Link className="btn-secondary btn-sm" href={href(f.page - 1)}>← Trước</Link>}
              {hasMore && <Link className="btn-secondary btn-sm" href={href(f.page + 1)}>Sau →</Link>}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
