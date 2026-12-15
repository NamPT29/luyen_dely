"use client";
import { useState } from "react";

async function start(body: object, setErr: (s: string) => void) {
  const res = await fetch("/api/attempts", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  const j = await res.json();
  if (res.ok) location.href = `/attempts/${j.id}`; else setErr(j.error ?? "Có lỗi xảy ra");
}

export function Starter({ chapters, exams }: { chapters: { id: string; name: string }[]; exams: { id: string; title: string; durationMinutes: number }[] }) {
  const [chapterId, setChapterId] = useState(chapters[0]?.id ?? "");
  const [count, setCount] = useState(10);
  const [err, setErr] = useState("");
  return (
    <div className="space-y-6">
      {err && <p className="text-red-600">{err}</p>}
      <section className="card space-y-3">
        <h2 className="font-semibold">Luyện theo chương</h2>
        <div className="flex flex-wrap gap-2">
          <select className="input" value={chapterId} onChange={(e) => setChapterId(e.target.value)}>
            {chapters.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
          <input className="input w-20" type="number" min={1} max={50} value={count} onChange={(e) => setCount(Number(e.target.value))} />
          <button className="btn" onClick={() => start({ mode: "practice", chapterId, count }, setErr)}>Bắt đầu</button>
          <button className="btn-ghost" onClick={() => start({ mode: "practice", onlyWrong: true, count }, setErr)}>Luyện lại câu sai</button>
        </div>
      </section>
      <section className="card space-y-2">
        <h2 className="font-semibold">Đề thi thử</h2>
        {exams.length === 0 && <p className="text-sm text-slate-500">Chưa có đề nào.</p>}
        {exams.map((e) => (
          <div key={e.id} className="flex items-center justify-between">
            <span>{e.title} <span className="text-sm text-slate-500">({e.durationMinutes} phút)</span></span>
            <button className="btn" onClick={() => start({ mode: "exam", examId: e.id }, setErr)}>Làm bài / Tiếp tục</button>
          </div>
        ))}
      </section>
    </div>
  );
}
