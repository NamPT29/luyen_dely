"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Pencil, Trash2, X } from "lucide-react";
import { MathText } from "../Math";
import { QuestionImage } from "../QuestionImage";
import { Badge, LEVEL_LABEL, LEVEL_TONE, TYPE_LABEL, TYPE_TONE } from "../ui";
import { ActiveToggle } from "./ActiveToggle";

export interface QuestionRow {
  id: string; active: boolean; topicLabel: string | null; statement: string; image: string | null;
  chapterName: string; type: keyof typeof TYPE_LABEL; level: number;
}
export interface DeleteFilter {
  chapterId?: string; topicId?: string; level?: number; type?: "mcq" | "tf" | "numeric"; active?: boolean; search?: string;
}

type Target = { kind: "ids"; ids: string[] } | { kind: "filter" };

export function QuestionTable({ rows, total, filter, footer }: {
  rows: QuestionRow[];
  /** so cau khop bo loc (null neu khong loc: khong cho xoa tat ca) */
  total: number | null;
  filter: DeleteFilter;
  footer: React.ReactNode;
}) {
  const router = useRouter();
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [confirm, setConfirm] = useState<Target | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const allOnPage = rows.length > 0 && rows.every((r) => sel.has(r.id));
  const toggle = (id: string) => setSel((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const count = confirm?.kind === "ids" ? confirm.ids.length : total ?? 0;

  const run = async (t: Target) => {
    setBusy(true); setMsg(null);
    const r = await fetch("/api/admin/questions/delete", {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify(t.kind === "ids" ? { ids: t.ids } : { filter }),
    });
    const j = await r.json().catch(() => ({}));
    setBusy(false); setConfirm(null);
    if (!r.ok) return setMsg({ ok: false, text: j.error ?? "Có lỗi xảy ra" });
    setSel(new Set());
    setMsg({
      ok: true,
      text: `Đã xoá ${j.deleted} câu.` + (j.hidden ? ` ${j.hidden} câu đã có học sinh làm hoặc nằm trong đề thi nên được ẩn thay vì xoá (giữ lịch sử làm bài).` : ""),
    });
    router.refresh();
  };

  return (
    <>
      {msg && (
        <div className={`mb-3 rounded-lg px-4 py-3 text-sm ${msg.ok ? "bg-emerald-50 text-emerald-800" : "bg-red-50 text-red-700"}`}>{msg.text}</div>
      )}
      {(sel.size > 0 || total) && (
        <div className="mb-3 flex flex-wrap items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm">
          {sel.size > 0 ? (
            <>
              <span className="font-medium text-slate-700">Đã chọn {sel.size} câu</span>
              <button className="btn-danger btn-sm" onClick={() => setConfirm({ kind: "ids", ids: [...sel] })}><Trash2 className="size-3.5" />Xoá câu đã chọn</button>
              <button className="btn-ghost btn-sm" onClick={() => setSel(new Set())}><X className="size-3.5" />Bỏ chọn</button>
            </>
          ) : <span className="text-slate-500">{total} câu khớp bộ lọc</span>}
          {total ? (
            <button className="btn-ghost btn-sm ml-auto text-red-600" onClick={() => setConfirm({ kind: "filter" })}>
              <Trash2 className="size-3.5" />Xoá tất cả {total} câu khớp bộ lọc
            </button>
          ) : null}
        </div>
      )}

      <div className="card overflow-hidden">
        <table className="w-full text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-left text-xs font-semibold tracking-wide text-slate-500 uppercase">
            <tr>
              <th className="w-10 py-3 pl-4">
                <input type="checkbox" className="size-4 accent-brand-600" aria-label="Chọn tất cả trên trang" checked={allOnPage}
                  onChange={() => setSel((s) => { const n = new Set(s); for (const r of rows) { if (allOnPage) n.delete(r.id); else n.add(r.id); } return n; })} />
              </th>
              <th className="px-4 py-3">Câu hỏi</th>
              <th className="hidden px-4 py-3 lg:table-cell">Chương</th>
              <th className="hidden px-4 py-3 md:table-cell">Phân loại</th>
              <th className="px-4 py-3 text-right">Thao tác</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rows.map((q) => (
              <tr key={q.id} className={sel.has(q.id) ? "bg-brand-50/60" : q.active ? "" : "bg-slate-50/70 text-slate-400"}>
                <td className="py-3 pl-4 align-top">
                  <input type="checkbox" className="mt-1 size-4 accent-brand-600" aria-label="Chọn câu" checked={sel.has(q.id)} onChange={() => toggle(q.id)} />
                </td>
                <td className="max-w-xl px-4 py-3">
                  {q.topicLabel && <p className="mb-1 text-xs font-medium text-brand-700">{q.topicLabel}</p>}
                  {q.statement && <div className="line-clamp-2"><MathText text={q.statement} /></div>}
                  {q.image && <QuestionImage id={q.image} imgClassName="max-h-24 w-auto" compact />}
                  <div className="mt-1 flex flex-wrap gap-1.5 md:hidden"><Badge tone={TYPE_TONE[q.type]}>{TYPE_LABEL[q.type]}</Badge><Badge tone={LEVEL_TONE[q.level]}>{LEVEL_LABEL[q.level]}</Badge></div>
                </td>
                <td className="hidden px-4 py-3 whitespace-nowrap text-slate-600 lg:table-cell">{q.chapterName}</td>
                <td className="hidden px-4 py-3 md:table-cell">
                  <div className="flex flex-col items-start gap-1">
                    <Badge tone={TYPE_TONE[q.type]}>{TYPE_LABEL[q.type]}</Badge>
                    <Badge tone={LEVEL_TONE[q.level]}>{LEVEL_LABEL[q.level]}</Badge>
                    {!q.active && <Badge>Đang ẩn</Badge>}
                  </div>
                </td>
                <td className="px-4 py-3">
                  <div className="flex flex-wrap justify-end gap-1">
                    <Link className="btn-ghost btn-sm" href={`/admin/questions/${q.id}`}><Pencil className="size-3.5" />Sửa</Link>
                    <ActiveToggle id={q.id} active={q.active} />
                    <button className="btn-ghost btn-sm text-red-600" onClick={() => setConfirm({ kind: "ids", ids: [q.id] })}><Trash2 className="size-3.5" />Xoá</button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {footer}
      </div>

      {confirm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4" role="dialog" aria-modal="true" onClick={() => !busy && setConfirm(null)}>
          <div className="card w-full max-w-md p-6" onClick={(e) => e.stopPropagation()}>
            <h2 className="text-lg font-semibold text-slate-900">Xoá {count} câu hỏi?</h2>
            <p className="mt-2 text-sm text-slate-600">
              Câu bị xoá sẽ mất hẳn và không khôi phục được. Câu đã có học sinh làm hoặc nằm trong đề thi sẽ được <b>ẩn</b> thay vì xoá để giữ lịch sử làm bài.
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button className="btn-secondary" disabled={busy} onClick={() => setConfirm(null)}>Huỷ</button>
              <button className="btn-danger" disabled={busy} onClick={() => run(confirm)}><Trash2 className="size-4" />{busy ? "Đang xoá…" : `Xoá ${count} câu`}</button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
