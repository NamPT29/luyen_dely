import Link from "next/link";
import { pageAdmin } from "@/lib/pages";
import { ctx } from "@/lib/server";
import { listChapters, listQuestions } from "@/services/questions";
import { ActiveToggle } from "@/components/admin/ActiveToggle";
import { MathText } from "@/components/Math";

export const dynamic = "force-dynamic";

export default async function Page() {
  await pageAdmin();
  const c = ctx();
  const [qs, chapters] = await Promise.all([listQuestions(c, { limit: 100 }), listChapters(c)]);
  const name = new Map(chapters.map((x) => [x.id, x.name]));
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between"><h1 className="text-lg font-semibold">Ngân hàng câu hỏi</h1><Link className="btn" href="/admin/questions/new">Thêm câu hỏi</Link></div>
      {qs.map((q) => (
        <div key={q.id} className={`card flex items-start justify-between gap-3 text-sm ${q.active ? "" : "opacity-50"}`}>
          <div><div className="text-xs text-slate-500">{name.get(q.chapterId)} · mức {q.level} · {q.type}</div><MathText text={q.content.statement} /></div>
          <div className="flex shrink-0 gap-2"><Link className="btn-ghost" href={`/admin/questions/${q.id}`}>Sửa</Link><ActiveToggle id={q.id} active={q.active} /></div>
        </div>
      ))}
    </div>
  );
}
