"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";

interface Init { id?: string; chapterId: string; level: number; type: "mcq" | "tf" | "numeric"; statement: string; texts: string[]; mcq: number; tf: boolean[]; answer: string; tolKind: "abs" | "rel"; tol: string; unit: string; explanation: string }

export function QuestionForm({ chapters, init }: { chapters: { id: string; name: string }[]; init?: Init }) {
  const router = useRouter();
  const [f, setF] = useState<Init>(init ?? { chapterId: chapters[0]?.id ?? "", level: 1, type: "mcq", statement: "", texts: ["", "", "", ""], mcq: 0, tf: [true, true, true, true], answer: "", tolKind: "abs", tol: "0", unit: "", explanation: "" });
  const [err, setErr] = useState("");
  const set = <K extends keyof Init>(k: K, v: Init[K]) => setF((p) => ({ ...p, [k]: v }));

  const body = () => {
    const base = { chapterId: f.chapterId, level: f.level, explanation: f.explanation || null };
    if (f.type === "mcq") return { ...base, content: { type: "mcq", statement: f.statement, options: f.texts }, answerKey: { type: "mcq", correct: f.mcq } };
    if (f.type === "tf") return { ...base, content: { type: "tf", statement: f.statement, statements: f.texts }, answerKey: { type: "tf", answers: f.tf } };
    return { ...base, content: { type: "numeric", statement: f.statement, ...(f.unit ? { unit: f.unit } : {}) },
      answerKey: { type: "numeric", answer: Number(f.answer.replace(",", ".")), tolerance: { kind: f.tolKind, value: Number(f.tol.replace(",", ".")) / (f.tolKind === "rel" ? 100 : 1) } } };
  };

  return (
    <form className="card space-y-3" onSubmit={async (e) => {
      e.preventDefault(); setErr("");
      const res = await fetch(f.id ? `/api/admin/questions/${f.id}` : "/api/admin/questions", { method: f.id ? "PUT" : "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body()) });
      if (res.ok) { router.push("/admin"); router.refresh(); }
      else { const j = await res.json(); setErr(j.issues ? j.issues.map((i: { path: string; message: string }) => `${i.path}: ${i.message}`).join("; ") : j.error); }
    }}>
      <div className="flex flex-wrap gap-2">
        <select className="input" value={f.chapterId} onChange={(e) => set("chapterId", e.target.value)}>{chapters.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
        <select className="input" value={f.level} onChange={(e) => set("level", Number(e.target.value))}>{[1, 2, 3, 4].map((l) => <option key={l} value={l}>Mức {l}</option>)}</select>
        <select className="input" value={f.type} onChange={(e) => set("type", e.target.value as Init["type"])}>
          <option value="mcq">Trắc nghiệm</option><option value="tf">Đúng/sai</option><option value="numeric">Đáp án số</option></select>
      </div>
      <textarea className="input w-full" rows={3} placeholder="Đề bài (dùng $...$ cho công thức)" value={f.statement} onChange={(e) => set("statement", e.target.value)} />
      {f.type !== "numeric" && [0, 1, 2, 3].map((i) => (
        <div key={i} className="flex items-center gap-2">
          {f.type === "mcq"
            ? <input type="radio" name="correct" checked={f.mcq === i} onChange={() => set("mcq", i)} title="Đáp án đúng" />
            : <select className="input" value={String(f.tf[i])} onChange={(e) => set("tf", f.tf.map((x, j) => (j === i ? e.target.value === "true" : x)))}><option value="true">Đúng</option><option value="false">Sai</option></select>}
          <input className="input flex-1" placeholder={f.type === "mcq" ? `Đáp án ${"ABCD"[i]}` : `Ý ${"abcd"[i]}`} value={f.texts[i]} onChange={(e) => set("texts", f.texts.map((x, j) => (j === i ? e.target.value : x)))} />
        </div>
      ))}
      {f.type === "numeric" && (
        <div className="flex flex-wrap gap-2">
          <input className="input" placeholder="Đáp án" value={f.answer} onChange={(e) => set("answer", e.target.value)} />
          <select className="input" value={f.tolKind} onChange={(e) => set("tolKind", e.target.value as "abs" | "rel")}><option value="abs">Dung sai tuyệt đối</option><option value="rel">Dung sai % </option></select>
          <input className="input w-24" placeholder="Dung sai" value={f.tol} onChange={(e) => set("tol", e.target.value)} />
          <input className="input w-24" placeholder="Đơn vị" value={f.unit} onChange={(e) => set("unit", e.target.value)} />
        </div>
      )}
      <textarea className="input w-full" rows={3} placeholder="Lời giải" value={f.explanation} onChange={(e) => set("explanation", e.target.value)} />
      {err && <p className="text-sm text-red-600">{err}</p>}
      <button className="btn">Lưu</button>
    </form>
  );
}

export type { Init as QuestionFormInit };
