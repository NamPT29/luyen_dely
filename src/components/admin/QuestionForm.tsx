"use client";
import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, Eye, Save } from "lucide-react";
import { MathText } from "../Math";
import { QuestionImage } from "../QuestionImage";
import { LEVEL_LABEL, TYPE_LABEL } from "../ui";

export interface QuestionFormInit {
  id?: string; chapterId: string; level: number; type: "mcq" | "tf" | "numeric"; statement: string; texts: string[];
  mcq: number; tf: boolean[]; answer: string; tolKind: "abs" | "rel"; tol: string; unit: string; explanation: string;
  /** Anh de bai (giu nguyen khi sua). */
  image?: string;
}
type Init = QuestionFormInit;

export function QuestionForm({ chapters, init }: { chapters: { id: string; name: string }[]; init?: Init }) {
  const router = useRouter();
  const [f, setF] = useState<Init>(init ?? { chapterId: chapters[0]?.id ?? "", level: 1, type: "mcq", statement: "", texts: ["", "", "", ""], mcq: 0, tf: [true, true, true, true], answer: "", tolKind: "abs", tol: "0", unit: "", explanation: "" });
  const [err, setErr] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const set = <K extends keyof Init>(k: K, v: Init[K]) => setF((p) => ({ ...p, [k]: v }));

  const body = () => {
    const base = { chapterId: f.chapterId, level: f.level, explanation: f.explanation.trim() || null };
    const img = f.image ? { image: f.image } : {};
    if (f.type === "mcq") return { ...base, content: { type: "mcq", statement: f.statement, ...img, options: f.texts }, answerKey: { type: "mcq", correct: f.mcq } };
    if (f.type === "tf") return { ...base, content: { type: "tf", statement: f.statement, ...img, statements: f.texts }, answerKey: { type: "tf", answers: f.tf } };
    return { ...base, content: { type: "numeric", statement: f.statement, ...img, ...(f.unit.trim() ? { unit: f.unit.trim() } : {}) },
      answerKey: { type: "numeric", answer: Number(f.answer.replace(",", ".")), tolerance: { kind: f.tolKind, value: Number((f.tol || "0").replace(",", ".")) / (f.tolKind === "rel" ? 100 : 1) } } };
  };

  return (
    <form className="space-y-6" onSubmit={async (e) => {
      e.preventDefault(); setErr([]); setBusy(true);
      const res = await fetch(f.id ? `/api/admin/questions/${f.id}` : "/api/admin/questions", { method: f.id ? "PUT" : "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body()) });
      if (res.ok) { router.push("/admin"); router.refresh(); return; }
      const j = await res.json().catch(() => ({}));
      setErr(j.issues ? j.issues.map((i: { path: string; message: string }) => `${i.path || "câu hỏi"}: ${i.message}`) : [j.error ?? "Có lỗi xảy ra"]);
      setBusy(false);
    }}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link href="/admin" className="mb-1 inline-flex items-center gap-1 text-sm text-slate-500 hover:text-slate-700"><ArrowLeft className="size-4" />Ngân hàng câu hỏi</Link>
          <h1 className="text-2xl font-bold text-slate-900">{f.id ? "Sửa câu hỏi" : "Thêm câu hỏi"}</h1>
        </div>
        <button className="btn" disabled={busy}><Save className="size-4" />{busy ? "Đang lưu…" : "Lưu câu hỏi"}</button>
      </div>

      {err.length > 0 && <ul className="list-inside list-disc rounded-lg bg-rose-50 px-4 py-3 text-sm text-rose-700" role="alert">{err.map((m) => <li key={m}>{m}</li>)}</ul>}

      <div className="grid gap-6 lg:grid-cols-2">
        <div className="space-y-6">
          <section className="card space-y-4 p-5">
            <h2 className="font-semibold text-slate-900">Phân loại</h2>
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="sm:col-span-3"><label className="label" htmlFor="chapter">Chương</label>
                <select id="chapter" className="input" value={f.chapterId} onChange={(e) => set("chapterId", e.target.value)}>{chapters.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></div>
              <div className="sm:col-span-2"><label className="label">Dạng câu</label>
                <div className="grid grid-cols-3 gap-1 rounded-lg bg-slate-100 p-1">
                  {(Object.keys(TYPE_LABEL) as Init["type"][]).map((t) => (
                    <button type="button" key={t} onClick={() => set("type", t)} className={`rounded-md px-2 py-1.5 text-xs font-medium ${f.type === t ? "bg-white text-slate-900 shadow-sm" : "text-slate-500"}`}>{TYPE_LABEL[t]}</button>
                  ))}
                </div></div>
              <div><label className="label" htmlFor="level">Mức độ</label>
                <select id="level" className="input" value={f.level} onChange={(e) => set("level", Number(e.target.value))}>{[1, 2, 3, 4].map((l) => <option key={l} value={l}>{l}. {LEVEL_LABEL[l]}</option>)}</select></div>
            </div>
          </section>

          <section className="card space-y-4 p-5">
            <div className="flex items-baseline justify-between"><h2 className="font-semibold text-slate-900">Nội dung</h2><span className="text-xs text-slate-400">Công thức: <code>$...$</code> hoặc <code>$$...$$</code></span></div>
            {f.image && (
              <div>
                <p className="label">Ảnh đề bài</p>
                <QuestionImage id={f.image} />
                <button type="button" className="btn-ghost btn-sm mt-1 text-rose-600" onClick={() => set("image", undefined)}>Bỏ ảnh (khi đã gõ lại đề bằng chữ)</button>
              </div>
            )}
            <div><label className="label" htmlFor="statement">Đề bài{f.image ? " (không bắt buộc khi có ảnh)" : ""}</label>
              <textarea id="statement" className="input font-mono text-[13px]" rows={4} value={f.statement} onChange={(e) => set("statement", e.target.value)} placeholder="Ví dụ: Vật rơi tự do trong $2\,\mathrm{s}$..." /></div>
            {f.type !== "numeric" && (
              <div className="space-y-2">
                <p className="label">{f.type === "mcq" ? "Các phương án (chọn ô tròn ở đáp án đúng)" : "Các ý và đáp án Đúng/Sai"}</p>
                {[0, 1, 2, 3].map((i) => (
                  <div key={i} className="flex items-center gap-2">
                    {f.type === "mcq" ? (
                      <label className={`grid size-8 shrink-0 cursor-pointer place-items-center rounded-full border text-sm font-semibold ${f.mcq === i ? "border-emerald-500 bg-emerald-500 text-white" : "border-slate-300 text-slate-500"}`} title="Đặt làm đáp án đúng">
                        <input type="radio" name="correct" className="sr-only" checked={f.mcq === i} onChange={() => set("mcq", i)} />{"ABCD"[i]}
                      </label>
                    ) : (
                      <button type="button" onClick={() => set("tf", f.tf.map((x, j) => (j === i ? !x : x)))}
                        className={`w-14 shrink-0 rounded-md px-2 py-1.5 text-xs font-semibold ${f.tf[i] ? "bg-emerald-500 text-white" : "bg-rose-500 text-white"}`}>{"abcd"[i]}) {f.tf[i] ? "Đúng" : "Sai"}</button>
                    )}
                    <input className="input font-mono text-[13px]" aria-label={f.type === "mcq" ? `Phương án ${"ABCD"[i]}` : `Ý ${"abcd"[i]}`} value={f.texts[i]} onChange={(e) => set("texts", f.texts.map((x, j) => (j === i ? e.target.value : x)))} />
                  </div>
                ))}
              </div>
            )}
            {f.type === "numeric" && (
              <div className="grid gap-3 sm:grid-cols-2">
                <div><label className="label" htmlFor="answer">Đáp án</label><input id="answer" className="input" inputMode="decimal" value={f.answer} onChange={(e) => set("answer", e.target.value)} placeholder="19,6" /></div>
                <div><label className="label" htmlFor="unit">Đơn vị (hiện cho học sinh)</label><input id="unit" className="input" value={f.unit} onChange={(e) => set("unit", e.target.value)} placeholder="m/s" /></div>
                <div><label className="label" htmlFor="tolkind">Kiểu dung sai</label>
                  <select id="tolkind" className="input" value={f.tolKind} onChange={(e) => set("tolKind", e.target.value as "abs" | "rel")}><option value="abs">Tuyệt đối (±)</option><option value="rel">Tương đối (%)</option></select></div>
                <div><label className="label" htmlFor="tol">Dung sai {f.tolKind === "rel" ? "(%)" : ""}</label><input id="tol" className="input" inputMode="decimal" value={f.tol} onChange={(e) => set("tol", e.target.value)} /></div>
              </div>
            )}
            <div><label className="label" htmlFor="explanation">Lời giải</label>
              <textarea id="explanation" className="input font-mono text-[13px]" rows={4} value={f.explanation} onChange={(e) => set("explanation", e.target.value)} /></div>
          </section>
        </div>

        <section className="card h-fit p-5 lg:sticky lg:top-24">
          <h2 className="mb-4 flex items-center gap-2 font-semibold text-slate-900"><Eye className="size-4" />Xem trước (học sinh thấy)</h2>
          <div className="rounded-lg border border-slate-200 p-4">
            {f.statement ? <p className="leading-relaxed"><MathText text={f.statement} /></p> : !f.image && <p className="text-slate-400">Đề bài sẽ hiện ở đây…</p>}
            {f.image && <QuestionImage id={f.image} className="mt-2" />}
            {f.type !== "numeric" && (
              <ul className="mt-3 space-y-1.5 text-sm">
                {f.texts.map((t, i) => (
                  <li key={i} className={`rounded-md border px-3 py-1.5 ${f.type === "mcq" && f.mcq === i ? "border-emerald-300 bg-emerald-50" : "border-slate-200"}`}>
                    <b>{f.type === "mcq" ? "ABCD"[i] + "." : "abcd"[i] + ")"}</b> {t ? <MathText text={t} /> : <span className="text-slate-400">{f.image ? "(trong ảnh)" : "…"}</span>}
                    {f.type === "tf" && <span className={`float-right text-xs font-semibold ${f.tf[i] ? "text-emerald-600" : "text-rose-600"}`}>{f.tf[i] ? "Đ" : "S"}</span>}
                  </li>
                ))}
              </ul>
            )}
            {f.type === "numeric" && <p className="mt-3 text-sm text-slate-600">Đáp án: <b>{f.answer || "…"}</b> {f.unit} {Number(f.tol) > 0 && <span className="text-slate-400">(± {f.tol}{f.tolKind === "rel" ? "%" : ""})</span>}</p>}
          </div>
          {f.explanation && <div className="mt-4 rounded-lg bg-brand-50/60 p-4 text-sm whitespace-pre-line"><p className="mb-1 font-semibold text-brand-900">Lời giải</p><MathText text={f.explanation} /></div>}
        </section>
      </div>
    </form>
  );
}
