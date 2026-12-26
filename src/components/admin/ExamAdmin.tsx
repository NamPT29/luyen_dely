"use client";
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, Clock, FileText, Globe, Lock, Plus, Search, Sparkles, Trash2 } from "lucide-react";
import { MathText } from "../Math";
import { Badge, LEVEL_LABEL, TYPE_LABEL, TYPE_TONE, fmt } from "../ui";
import { TERMS } from "@/lib/terms";
import { GRADES } from "@/db/chapters";

type QType = keyof typeof TYPE_LABEL;
type Cell = { chapterId: string; level: string; type: string; count: number };
type CountRow = { chapterId: string; level: number; type: QType; n: number };
type QRow = { id: string; type: QType; level: number; chapterId: string; content: { statement: string } };

const TN2025: Cell[] = [
  { chapterId: "", level: "", type: "mcq", count: 18 },
  { chapterId: "", level: "", type: "tf", count: 4 },
  { chapterId: "", level: "", type: "numeric", count: 6 },
];

export function ExamAdmin({ chapters, exams, counts, points }: {
  chapters: { id: string; name: string }[];
  exams: { id: string; title: string; durationMinutes: number; published: boolean; questionCount: number; createdAt: string; grade: number | null; term: string | null }[];
  counts: CountRow[];
  points: Record<QType, number>;
}) {
  const router = useRouter();
  const [tab, setTab] = useState<"matrix" | "manual">("matrix");
  const [title, setTitle] = useState("");
  const [minutes, setMinutes] = useState(50);
  const [grade, setGrade] = useState("");
  const [term, setTerm] = useState("");
  const [cells, setCells] = useState<Cell[]>(TN2025);
  const [picked, setPicked] = useState<QRow[]>([]);
  const [err, setErr] = useState("");
  const [ok, setOk] = useState("");
  const [busy, setBusy] = useState(false);

  const available = (c: Cell) => counts.filter((r) => (!c.chapterId || r.chapterId === c.chapterId) && (!c.level || r.level === Number(c.level)) && (!c.type || r.type === c.type)).reduce((s, r) => s + r.n, 0);
  const upd = (i: number, p: Partial<Cell>) => setCells(cells.map((c, j) => (j === i ? { ...c, ...p } : c)));
  const totalQ = tab === "matrix" ? cells.reduce((s, c) => s + c.count, 0) : picked.length;
  const totalPts = tab === "matrix"
    ? cells.every((c) => c.type) ? cells.reduce((s, c) => s + c.count * points[c.type as QType], 0) : null
    : picked.reduce((s, q) => s + points[q.type], 0);
  const short = cells.some((c) => c.count > available(c));

  const create = async () => {
    setErr(""); setOk(""); setBusy(true);
    const meta = { title, durationMinutes: minutes, grade: grade ? Number(grade) : null, term: term || null };
    const body = tab === "matrix"
      ? { ...meta, matrix: cells.map((c) => ({ count: c.count, ...(c.chapterId ? { chapterId: c.chapterId } : {}), ...(c.level ? { level: Number(c.level) } : {}), ...(c.type ? { type: c.type } : {}) })) }
      : { ...meta, questionIds: picked.map((q) => q.id) };
    const r = await fetch("/api/admin/exams", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    const j = await r.json().catch(() => ({}));
    setBusy(false);
    if (r.ok) { setOk(`Đã tạo đề “${title}”. Bấm “Công bố” để học sinh thấy.`); setTitle(""); setPicked([]); router.refresh(); }
    else setErr(j.issues?.map((i: { path: string; message: string }) => `${i.path}: ${i.message}`).join("; ") ?? j.error ?? "Có lỗi xảy ra");
  };

  const patch = async (id: string, body: object) => {
    await fetch(`/api/admin/exams/${id}`, { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    router.refresh();
  };
  const togglePublish = (id: string, published: boolean) => patch(id, { published });

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
      <section className="card p-5">
        <h2 className="mb-4 font-semibold text-slate-900">Tạo đề mới</h2>
        <div className="grid gap-3 sm:grid-cols-[1fr_140px] lg:grid-cols-[1fr_120px_130px_170px]">
          <div><label className="label" htmlFor="title">Tên đề</label><input id="title" className="input" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Đề thi thử số 1 – Học kì I" /></div>
          <div><label className="label" htmlFor="minutes">Thời gian (phút)</label><input id="minutes" className="input" type="number" min={1} max={600} value={minutes} onChange={(e) => setMinutes(Number(e.target.value))} /></div>
          <div><label className="label" htmlFor="grade">Lớp</label>
            <select id="grade" className="input" value={grade} onChange={(e) => setGrade(e.target.value)}><option value="">Chưa chọn</option>{GRADES.map((g) => <option key={g} value={g}>Lớp {g}</option>)}</select></div>
          <div><label className="label" htmlFor="term">Kì thi (mục Luyện đề)</label>
            <select id="term" className="input" value={term} onChange={(e) => setTerm(e.target.value)}><option value="">Đề khác</option>{TERMS.map((t) => <option key={t.key} value={t.key}>{t.label}</option>)}</select></div>
        </div>

        <div className="mt-5 mb-4 grid grid-cols-2 gap-1 rounded-lg bg-slate-100 p-1 text-sm sm:w-80">
          {([["matrix", "Theo ma trận"], ["manual", "Chọn thủ công"]] as const).map(([k, l]) => (
            <button key={k} onClick={() => setTab(k)} className={`rounded-md py-1.5 font-medium ${tab === k ? "bg-white text-slate-900 shadow-sm" : "text-slate-500"}`}>{l}</button>
          ))}
        </div>

        {tab === "matrix" ? (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm text-slate-500">Mỗi dòng chọn ngẫu nhiên số câu theo điều kiện. Câu không trùng giữa các dòng.</p>
              <button className="btn-ghost btn-sm text-brand-700" onClick={() => { setCells(TN2025); setMinutes(50); }}><Sparkles className="size-3.5" />Cấu trúc đề TN 2025</button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[600px] table-fixed text-sm">
                <colgroup><col /><col className="w-32" /><col className="w-36" /><col className="w-20" /><col className="w-20" /><col className="w-9" /></colgroup>
                <thead className="text-left text-xs text-slate-500"><tr><th className="pb-2 font-medium">Chương</th><th className="pb-2 font-medium">Mức độ</th><th className="pb-2 font-medium">Dạng</th><th className="pb-2 font-medium">Số câu</th><th className="pb-2 text-right font-medium">Có sẵn</th><th /></tr></thead>
                <tbody>
                  {cells.map((c, i) => {
                    const av = available(c);
                    return (
                      <tr key={i} className="align-middle">
                        <td className="py-1 pr-2"><select className="input py-1.5" value={c.chapterId} onChange={(e) => upd(i, { chapterId: e.target.value })}><option value="">Mọi chương</option>{chapters.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select></td>
                        <td className="py-1 pr-2"><select className="input py-1.5" value={c.level} onChange={(e) => upd(i, { level: e.target.value })}><option value="">Mọi mức</option>{[1, 2, 3, 4].map((l) => <option key={l} value={l}>{LEVEL_LABEL[l]}</option>)}</select></td>
                        <td className="py-1 pr-2"><select className="input py-1.5" value={c.type} onChange={(e) => upd(i, { type: e.target.value })}><option value="">Mọi dạng</option>{Object.entries(TYPE_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></td>
                        <td className="py-1 pr-2"><input className="input py-1.5" type="number" min={1} value={c.count} onChange={(e) => upd(i, { count: Math.max(1, Number(e.target.value)) })} /></td>
                        <td className={`py-1 text-right font-medium ${c.count > av ? "text-rose-600" : "text-slate-500"}`}>{av} câu</td>
                        <td className="py-1 pl-1"><button className="btn-ghost p-1.5" aria-label="Xoá dòng" disabled={cells.length === 1} onClick={() => setCells(cells.filter((_, j) => j !== i))}><Trash2 className="size-4" /></button></td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <button className="btn-ghost btn-sm" onClick={() => setCells([...cells, { chapterId: "", level: "", type: "mcq", count: 1 }])}><Plus className="size-3.5" />Thêm dòng</button>
            {short && <p className="flex items-center gap-2 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800"><AlertTriangle className="size-4" />Có dòng yêu cầu nhiều hơn số câu đang có. Hãy giảm số câu hoặc nhập thêm câu hỏi.</p>}
          </div>
        ) : (
          <ManualPicker chapters={chapters} picked={picked} setPicked={setPicked} />
        )}

        <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
          <p className="text-sm text-slate-500"><b className="text-slate-900">{totalQ}</b> câu{totalPts != null && <> · tổng <b className="text-slate-900">{fmt(totalPts)}</b> điểm</>} · {minutes} phút</p>
          <button className="btn" disabled={busy || !title.trim() || totalQ === 0 || (tab === "matrix" && short)} onClick={create}><Plus className="size-4" />{busy ? "Đang tạo…" : "Tạo đề"}</button>
        </div>
        {err && <p className="mt-3 rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700" role="alert">{err}</p>}
        {ok && <p className="mt-3 rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-800" role="status">{ok}</p>}
      </section>

      <section className="h-fit">
        <h2 className="mb-3 font-semibold text-slate-900">Đề đã tạo ({exams.length})</h2>
        {exams.length === 0 && <div className="card p-5 text-sm text-slate-500">Chưa có đề nào.</div>}
        <div className="space-y-3">
          {exams.map((e) => (
            <div key={e.id} className="card p-4">
              <div className="flex items-start justify-between gap-2">
                <p className="font-medium text-slate-900">{e.title}</p>
                {e.published ? <Badge tone="green"><Globe className="size-3" />Đã công bố</Badge> : <Badge><Lock className="size-3" />Nháp</Badge>}
              </div>
              <p className="mt-1 flex gap-3 text-xs text-slate-500">
                <span className="flex items-center gap-1"><FileText className="size-3.5" />{e.questionCount} câu</span>
                <span className="flex items-center gap-1"><Clock className="size-3.5" />{e.durationMinutes} phút</span>
                <span>{new Date(e.createdAt).toLocaleDateString("vi-VN")}</span>
              </p>
              <div className="mt-2 grid grid-cols-2 gap-2">
                <select aria-label="Lớp" className="input py-1 text-xs" value={e.grade ?? ""} onChange={(ev) => patch(e.id, { grade: ev.target.value ? Number(ev.target.value) : null })}>
                  <option value="">Chưa chọn lớp</option>{GRADES.map((g) => <option key={g} value={g}>Lớp {g}</option>)}
                </select>
                <select aria-label="Kì thi" className="input py-1 text-xs" value={e.term ?? ""} onChange={(ev) => patch(e.id, { term: ev.target.value || null })}>
                  <option value="">Đề khác</option>{TERMS.map((t) => <option key={t.key} value={t.key}>{t.label}</option>)}
                </select>
              </div>
              <button className={`${e.published ? "btn-secondary" : "btn"} btn-sm mt-3 w-full`} onClick={() => togglePublish(e.id, !e.published)}>{e.published ? "Gỡ công bố" : "Công bố cho học sinh"}</button>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

function ManualPicker({ chapters, picked, setPicked }: { chapters: { id: string; name: string }[]; picked: QRow[]; setPicked: (q: QRow[]) => void }) {
  const [chapter, setChapter] = useState("");
  const [type, setType] = useState("");
  const [q, setQ] = useState("");
  const [rows, setRows] = useState<QRow[]>([]);
  const sel = useMemo(() => new Set(picked.map((p) => p.id)), [picked]);

  useEffect(() => {
    const t = setTimeout(async () => {
      const p = new URLSearchParams({ active: "true", limit: "100", ...(chapter ? { chapterId: chapter } : {}), ...(type ? { type } : {}), ...(q ? { search: q } : {}) });
      const r = await fetch(`/api/admin/questions?${p}`);
      if (r.ok) setRows(await r.json());
    }, 250);
    return () => clearTimeout(t);
  }, [chapter, type, q]);

  return (
    <div className="space-y-3">
      <div className="grid gap-2 sm:grid-cols-[1fr_1fr_1fr]">
        <div className="relative"><Search className="pointer-events-none absolute top-2.5 left-3 size-4 text-slate-400" /><input className="input pl-9" placeholder="Tìm đề bài…" value={q} onChange={(e) => setQ(e.target.value)} /></div>
        <select className="input" value={chapter} onChange={(e) => setChapter(e.target.value)}><option value="">Mọi chương</option>{chapters.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select>
        <select className="input" value={type} onChange={(e) => setType(e.target.value)}><option value="">Mọi dạng</option>{Object.entries(TYPE_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
      </div>
      <ul className="max-h-80 divide-y divide-slate-100 overflow-y-auto rounded-lg border border-slate-200">
        {rows.length === 0 && <li className="px-3 py-6 text-center text-sm text-slate-500">Không có câu hỏi phù hợp.</li>}
        {rows.map((r) => (
          <li key={r.id}>
            <label className={`flex cursor-pointer items-start gap-3 px-3 py-2 text-sm hover:bg-slate-50 ${sel.has(r.id) ? "bg-brand-50/60" : ""}`}>
              <input type="checkbox" className="mt-1 size-4 accent-brand-600" checked={sel.has(r.id)} onChange={() => setPicked(sel.has(r.id) ? picked.filter((p) => p.id !== r.id) : [...picked, r])} />
              <span className="flex-1"><span className="line-clamp-2"><MathText text={r.content.statement} /></span></span>
              <Badge tone={TYPE_TONE[r.type]}>{TYPE_LABEL[r.type]}</Badge>
            </label>
          </li>
        ))}
      </ul>
      <p className="text-xs text-slate-500">Đã chọn {picked.length} câu. Thứ tự trong đề theo thứ tự chọn; khi làm bài, câu được xếp vào 3 phần theo dạng.</p>
    </div>
  );
}
