import type { Metadata } from "next";
import { chapterLabel } from "@/db/chapters";
import Link from "next/link";
import { ChevronRight, FileQuestion, Plus, Search, Upload } from "lucide-react";
import { pageAdmin } from "@/lib/pages";
import { ctx } from "@/lib/server";
import { countQuestions, listChapters, listQuestions, questionCounts, type QuestionFilter } from "@/services/questions";
import { adminTree, listTopics } from "@/services/topics";
import { AdminTree, kindLabel } from "@/components/admin/AdminTree";
import { QuestionTable } from "@/components/admin/QuestionTable";
import { EmptyState, LEVEL_LABEL, PageHeader, StatCard, TYPE_LABEL } from "@/components/ui";
import { CheckCircle2, Database, EyeOff, Layers } from "lucide-react";
import { STORAGE_LIMIT_BYTES, formatBytes, serverRegions, storageStats } from "@/services/storage";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Ngân hàng câu hỏi" };

const PAGE = 30;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await pageAdmin();
  const sp = await searchParams;
  const f = { chapter: one(sp.chapter), kind: one(sp.kind), topic: one(sp.topic), level: one(sp.level), type: one(sp.type), status: one(sp.status), q: one(sp.q), page: Math.max(1, Number(one(sp.page)) || 1) };
  const c = ctx();
  const type = f.type === "mcq" || f.type === "tf" || f.type === "numeric" ? f.type : undefined;
  const uuid = (v: string) => (/^[0-9a-f-]{36}$/i.test(v) ? v : undefined);
  const filter: QuestionFilter = {
    chapterId: uuid(f.chapter), topicId: uuid(f.topic),
    kind: f.kind === "qualitative" || f.kind === "quantitative" || f.kind === "exam" || f.kind === "none" ? f.kind : undefined,
    level: f.level ? Number(f.level) : undefined, type,
    active: f.status === "active" ? true : f.status === "hidden" ? false : undefined, search: f.q || undefined,
  };
  const filtered = !!(f.chapter || f.kind || f.topic || f.level || f.type || f.status || f.q);
  const [qs, chapters, counts, topics, total, tree, storage] = await Promise.all([
    listQuestions(c, { ...filter, limit: PAGE + 1, offset: (f.page - 1) * PAGE }),
    listChapters(c),
    questionCounts(c),
    listTopics(c),
    filtered ? countQuestions(c, filter) : Promise.resolve(null),
    adminTree(c),
    storageStats(c),
  ]);
  const regions = serverRegions();
  const usedPct = Math.round((storage.databaseBytes / STORAGE_LIMIT_BYTES) * 100);
  const topicName = new Map(topics.map((t) => [t.id, (t.kind === "qualitative" ? "Định tính · " : t.kind === "exam" ? "Đề thi · " : "Định lượng · ") + t.title.replace(/^(Dạng [\d.]+)\..*$/, "$1")]));
  const name = new Map(chapters.map((x) => [x.id, `Lý ${x.grade} · ` + x.name.replace(/^Chương\s+(\d+)\.\s*/, "C$1. ")]));
  const sum = (pred: (r: (typeof counts)[number]) => boolean) => counts.filter(pred).reduce((s, r) => s + r.n, 0);
  const hasMore = qs.length > PAGE;
  const href = (page: number) => `/admin?${new URLSearchParams({ ...Object.fromEntries(Object.entries(f).filter(([k, v]) => k !== "page" && v)), page: String(page) } as Record<string, string>)}`;
  const curChapter = chapters.find((x) => x.id === f.chapter);
  const curTopic = topics.find((t) => t.id === f.topic);
  const crumbs = [curChapter ? chapterLabel(curChapter) : null, f.kind ? kindLabel(f.kind) : null, curTopic?.title].filter(Boolean) as string[];
  const keep = { chapter: f.chapter, kind: f.kind, topic: f.topic };

  return (
    <div>
      <PageHeader title="Ngân hàng câu hỏi" description="Thêm, sửa, ẩn câu hỏi. Câu bị ẩn không xuất hiện trong đề mới nhưng vẫn giữ trong bài đã làm."
        actions={<><Link href="/admin/import" className="btn-secondary"><Upload className="size-4" />Nhập câu hỏi</Link><Link href="/admin/questions/new" className="btn"><Plus className="size-4" />Thêm câu hỏi</Link></>} />

      <div className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <StatCard icon={Layers} label="Tổng số câu" value={sum(() => true)} />
        <StatCard icon={CheckCircle2} label="Đang dùng" value={sum((r) => r.active)} tone="green" />
        <StatCard icon={EyeOff} label="Đang ẩn" value={sum((r) => !r.active)} tone="slate" />
        <StatCard icon={FileQuestion} label="TN · Đ/S · Trả lời ngắn" tone="violet"
          value={<span className="text-xl">{sum((r) => r.active && r.type === "mcq")} · {sum((r) => r.active && r.type === "tf")} · {sum((r) => r.active && r.type === "numeric")}</span>} />
        <StatCard icon={Database} label="Dung lượng CSDL" tone={usedPct >= 80 ? "red" : usedPct >= 50 ? "amber" : "slate"}
          value={<span className="text-xl">{formatBytes(storage.databaseBytes)}</span>}
          hint={`${usedPct}% của ${formatBytes(STORAGE_LIMIT_BYTES)} (Neon miễn phí) · ảnh ${formatBytes(storage.images.bytes)}${regions.db ? ` · CSDL ${regions.db}` : ""}${regions.server ? ` · máy chủ ${regions.server}` : ""}`} />
      </div>

      <div className="grid items-start gap-4 lg:grid-cols-[300px_minmax(0,1fr)]">
        <div className="lg:sticky lg:top-24 lg:max-h-[calc(100vh-7rem)] lg:overflow-y-auto">
          <AdminTree tree={tree} sel={keep} />
        </div>
        <div className="min-w-0">
          <div className="mb-3 flex flex-wrap items-center gap-1 text-sm">
            <Link href="/admin" className="text-slate-500 hover:text-brand-700">Tất cả câu hỏi</Link>
            {crumbs.map((x, i) => (
              <span key={i} className="flex items-center gap-1"><ChevronRight className="size-3.5 text-slate-400" />
                <span className={i === crumbs.length - 1 ? "font-semibold text-slate-900" : "text-slate-500"}>{x}</span></span>
            ))}
            {total != null && <span className="ml-2 text-slate-400">· {total} câu</span>}
          </div>
      <form className="card mb-4 grid gap-3 p-4 sm:grid-cols-2 xl:grid-cols-[2fr_1fr_1fr_1fr_auto]" method="get">
        {Object.entries(keep).map(([k, v]) => v ? <input key={k} type="hidden" name={k} value={v} /> : null)}
        <div className="relative sm:col-span-2 xl:col-span-1">
          <Search className="pointer-events-none absolute top-2.5 left-3 size-4 text-slate-400" />
          <input name="q" defaultValue={f.q} placeholder="Tìm trong đề bài…" className="input pl-9" aria-label="Tìm kiếm" />
        </div>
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
          <button className="btn flex-1">Lọc</button>
          {(f.q || f.type || f.level || f.status) && <Link href={`/admin?${new URLSearchParams(Object.entries(keep).filter(([, v]) => v) as [string, string][])}`} className="btn-ghost">Xoá lọc</Link>}
        </div>
      </form>

      {qs.length === 0 ? (
        <EmptyState icon={FileQuestion} title={filtered ? "Không có câu nào khớp bộ lọc" : "Chưa có câu hỏi"} description={filtered ? undefined : "Thêm từng câu hoặc nhập hàng loạt từ file Excel."}
          action={filtered ? undefined : { href: "/admin/import", label: "Nhập từ Excel" }} />
      ) : (
        <QuestionTable
          key={JSON.stringify(f)}
          total={total}
          chapters={chapters.map((x) => ({ id: x.id, name: chapterLabel(x) }))}
          filter={filter}
          rows={qs.slice(0, PAGE).map((q) => ({
            id: q.id, active: q.active, type: q.type, level: q.level,
            topicLabel: q.topicId ? (f.topic ? `Câu ${q.topicPosition}` : `${topicName.get(q.topicId) ?? ""} · Câu ${q.topicPosition}`) : null,
            statement: q.content.statement ?? "", image: q.content.image ?? null,
            chapterName: name.get(q.chapterId) ?? "",
          }))}
          footer={
            <div className="flex items-center justify-between border-t border-slate-100 px-4 py-3 text-sm text-slate-500">
              <span>Trang {f.page}</span>
              <div className="flex gap-2">
                {f.page > 1 && <Link className="btn-secondary btn-sm" href={href(f.page - 1)}>← Trước</Link>}
                {hasMore && <Link className="btn-secondary btn-sm" href={href(f.page + 1)}>Sau →</Link>}
              </div>
            </div>
          }
        />
      )}
        </div>
      </div>
    </div>
  );
}
