import Link from "next/link";
import { ChevronRight, FolderOpen, Layers } from "lucide-react";
import type { AdminTree as Tree } from "@/services/topics";

const KIND_LABEL = { qualitative: "Định tính", quantitative: "Định lượng", exam: "Đề thi" } as const;

export interface TreeSel { chapter: string; kind: string; topic: string }

const qs = (p: Partial<TreeSel>) => {
  const u = new URLSearchParams(Object.entries(p).filter(([, v]) => v) as [string, string][]).toString();
  return u ? `/admin?${u}` : "/admin";
};

function Item({ href, active, label, count, depth, icon }: { href: string; active: boolean; label: string; count: number; depth: number; icon?: React.ReactNode }) {
  return (
    <Link href={href} title={label}
      className={`flex items-center gap-2 rounded-md py-1.5 pr-2 text-sm ${active ? "bg-brand-50 font-semibold text-brand-700" : "text-slate-700 hover:bg-slate-50"}`}
      style={{ paddingLeft: 8 + depth * 14 }}>
      {icon}
      <span className="min-w-0 flex-1 truncate">{label}</span>
      <span className={`shrink-0 text-xs tabular-nums ${active ? "text-brand-600" : "text-slate-400"}`}>{count}</span>
    </Link>
  );
}

/** Cay: Chuong -> Dinh tinh / Dinh luong / Cau le -> chuyen de. Mo san nhanh dang chon. */
export function AdminTree({ tree, sel }: { tree: Tree; sel: TreeSel }) {
  const total = tree.reduce((s, c) => s + c.total, 0);
  return (
    <nav className="card p-2" aria-label="Cây câu hỏi">
      <Item href="/admin" active={!sel.chapter && !sel.topic && !sel.kind} label="Tất cả câu hỏi" count={total} depth={0} icon={<Layers className="size-4 shrink-0 text-slate-400" />} />
      {tree.map((ch, i) => {
        const chOpen = sel.chapter === ch.id;
        const head = i === 0 || tree[i - 1]!.grade !== ch.grade;
        return (
          <div key={ch.id}>
          {head && (
            <p className="mt-3 mb-1 flex items-center justify-between px-2 text-xs font-semibold tracking-wide text-slate-400 uppercase">
              <span>Vật lí {ch.grade}</span>
              <span className="tabular-nums">{tree.filter((x) => x.grade === ch.grade).reduce((s, x) => s + x.total, 0)}</span>
            </p>
          )}
          <details open={chOpen} className="group/ch">
            <summary className={`flex cursor-pointer list-none items-center gap-1 rounded-md py-1.5 pr-2 pl-1 text-sm hover:bg-slate-50 ${chOpen && !sel.kind ? "bg-brand-50 font-semibold text-brand-700" : "font-medium text-slate-800"}`}>
              <ChevronRight className="size-4 shrink-0 text-slate-400 transition group-open/ch:rotate-90" />
              <Link href={qs({ chapter: ch.id })} className="min-w-0 flex-1 truncate" title={ch.name}>{ch.name}</Link>
              <span className="text-xs text-slate-400 tabular-nums">{ch.total}</span>
            </summary>
            {ch.kinds.map((k) => {
              const kOpen = chOpen && sel.kind === k.kind;
              return (
                <details key={k.kind} open={kOpen} className="group/k">
                  <summary className={`flex cursor-pointer list-none items-center gap-1 rounded-md py-1.5 pr-2 text-sm hover:bg-slate-50 ${kOpen && !sel.topic ? "bg-brand-50 font-semibold text-brand-700" : "text-slate-700"}`} style={{ paddingLeft: 18 }}>
                    <ChevronRight className={`size-4 shrink-0 text-slate-400 transition group-open/k:rotate-90 ${k.topics.length ? "" : "invisible"}`} />
                    <Link href={qs({ chapter: ch.id, kind: k.kind })} className="min-w-0 flex-1 truncate">{KIND_LABEL[k.kind]}</Link>
                    <span className="text-xs text-slate-400 tabular-nums">{k.total}</span>
                  </summary>
                  {k.topics.map((t) => (
                    <Item key={t.id} href={qs({ chapter: ch.id, kind: k.kind, topic: t.id })} active={sel.topic === t.id}
                      label={t.title} count={t.total} depth={3} icon={<FolderOpen className="size-3.5 shrink-0 text-slate-400" />} />
                  ))}
                </details>
              );
            })}
            {ch.loose > 0 && (
              <Item href={qs({ chapter: ch.id, kind: "none" })} active={chOpen && sel.kind === "none"} label="Câu lẻ (không thuộc chuyên đề)" count={ch.loose} depth={2} />
            )}
          </details>
          </div>
        );
      })}
    </nav>
  );
}

export const kindLabel = (k: string) => (k === "none" ? "Câu lẻ" : KIND_LABEL[k as keyof typeof KIND_LABEL] ?? "");
