"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";

type Cell = { chapterId: string; level: string; type: string; count: number };

export function ExamAdmin({ chapters, exams }: { chapters: { id: string; name: string }[]; exams: { id: string; title: string; durationMinutes: number; published: boolean }[] }) {
  const router = useRouter();
  const [title, setTitle] = useState("");
  const [minutes, setMinutes] = useState(45);
  const [cells, setCells] = useState<Cell[]>([{ chapterId: chapters[0]?.id ?? "", level: "", type: "", count: 5 }]);
  const [ids, setIds] = useState("");
  const [err, setErr] = useState("");
  const post = async (body: object) => {
    const r = await fetch("/api/admin/exams", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    if (r.ok) { setErr(""); router.refresh(); } else setErr((await r.json()).error);
  };
  const upd = (i: number, p: Partial<Cell>) => setCells(cells.map((c, j) => (j === i ? { ...c, ...p } : c)));
  return (
    <div className="space-y-4">
      <div className="card space-y-2">
        <h2 className="font-semibold">Tạo đề</h2>
        <div className="flex gap-2"><input className="input flex-1" placeholder="Tên đề" value={title} onChange={(e) => setTitle(e.target.value)} />
          <input className="input w-24" type="number" value={minutes} onChange={(e) => setMinutes(Number(e.target.value))} /> phút</div>
        <p className="text-sm font-medium">Theo ma trận</p>
        {cells.map((c, i) => (
          <div key={i} className="flex flex-wrap gap-2">
            <select className="input" value={c.chapterId} onChange={(e) => upd(i, { chapterId: e.target.value })}>{chapters.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select>
            <select className="input" value={c.level} onChange={(e) => upd(i, { level: e.target.value })}><option value="">Mọi mức</option>{[1, 2, 3, 4].map((l) => <option key={l} value={l}>Mức {l}</option>)}</select>
            <select className="input" value={c.type} onChange={(e) => upd(i, { type: e.target.value })}><option value="">Mọi dạng</option><option value="mcq">Trắc nghiệm</option><option value="tf">Đúng/sai</option><option value="numeric">Đáp án số</option></select>
            <input className="input w-20" type="number" min={1} value={c.count} onChange={(e) => upd(i, { count: Number(e.target.value) })} />
          </div>
        ))}
        <div className="flex gap-2">
          <button className="btn-ghost" onClick={() => setCells([...cells, { ...cells[0]!, count: 1 }])}>+ Dòng</button>
          <button className="btn" onClick={() => post({ title, durationMinutes: minutes, matrix: cells.map((c) => ({ chapterId: c.chapterId, count: c.count, ...(c.level ? { level: Number(c.level) } : {}), ...(c.type ? { type: c.type } : {}) })) })}>Tạo theo ma trận</button>
        </div>
        <p className="text-sm font-medium">Thủ công (mỗi dòng một ID câu hỏi)</p>
        <textarea className="input w-full" rows={3} value={ids} onChange={(e) => setIds(e.target.value)} />
        <button className="btn" onClick={() => post({ title, durationMinutes: minutes, questionIds: ids.split(/\s+/).filter(Boolean) })}>Tạo thủ công</button>
        {err && <p className="text-sm text-red-600">{err}</p>}
      </div>
      {exams.map((e) => (
        <div key={e.id} className="card flex items-center justify-between">
          <span>{e.title} ({e.durationMinutes} phút)</span>
          <button className="btn-ghost" onClick={async () => { await fetch(`/api/admin/exams/${e.id}`, { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ published: !e.published }) }); router.refresh(); }}>
            {e.published ? "Gỡ công bố" : "Công bố"}</button>
        </div>
      ))}
    </div>
  );
}
