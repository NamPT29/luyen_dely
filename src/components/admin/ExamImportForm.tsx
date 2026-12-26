"use client";
import Link from "next/link";
import { useRef, useState } from "react";
import { AlertTriangle, CheckCircle2, FileText, Upload } from "lucide-react";
import type { ExamImportPreview } from "@/services/examImport";
import { Badge, LEVEL_LABEL } from "../ui";

const FORMAT = [
  ["Heading 1", "“ĐỀ GIỮA HỌC KÌ 1 – SỐ 01” → một đề thi"],
  ["Heading 2 “Phần I / II / III”", "Trắc nghiệm A–D / Đúng–Sai 4 ý / Trả lời ngắn"],
  ["Mỗi câu", "Ảnh đề, ngay dưới là “Lời giải (đáp án: …)”, rồi các dòng lời giải"],
  ["Đáp án Phần I", "“C” hoặc “D (theo hướng dẫn)”"],
  ["Đáp án Phần II", "“Đ – S – Đ – Đ”, chấm lũy tiến"],
  ["Đáp án Phần III", "“−8 cm”, “≈ 17,3 cm/s”, “a = 4”, “π/3 rad”. Học sinh nhập số làm tròn ra đúng đáp án là được điểm"],
  ["Bảng đáp án nhanh", "Heading 2 “Bảng đáp án nhanh”: dùng để đối chiếu, lệch thì báo"],
  ["Bỏ khỏi đề", "Câu có đáp án “—”, “Không làm được”, biểu thức có ± hoặc √"],
];

export function ExamImportForm({ chapters }: { chapters: { id: string; name: string }[] }) {
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [chapterId, setChapterId] = useState(chapters.find((c) => /Lý 11 · Chương 1/.test(c.name))?.id ?? chapters[0]?.id ?? "");
  const [level, setLevel] = useState(2);
  const [duration, setDuration] = useState(50);
  const [published, setPublished] = useState(true);
  const [prev, setPrev] = useState<ExamImportPreview | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const send = async (mode: "preview" | "commit", f = file, ch = chapterId) => {
    if (!f) return;
    setBusy(true); setMsg(null);
    const fd = new FormData();
    fd.set("file", f); fd.set("mode", mode); fd.set("chapterId", ch); fd.set("level", String(level));
    fd.set("durationMinutes", String(duration)); fd.set("published", String(published));
    const r = await fetch("/api/admin/exams/import", { method: "POST", body: fd });
    const j = await r.json().catch(() => ({}));
    setBusy(false);
    if (!r.ok) return setMsg({ ok: false, text: j.error ?? (r.status === 413 ? "File quá lớn để gửi qua web" : "Có lỗi xảy ra") });
    if (mode === "preview") setPrev(j);
    else {
      setPrev(null); setFile(null);
      setMsg({ ok: true, text: `Đã tạo ${j.examsCreated} đề (${j.questionsInserted} câu mới${j.questionsReused ? `, dùng lại ${j.questionsReused} câu đã có` : ""})${j.examsSkipped ? `, bỏ qua ${j.examsSkipped} đề đã có` : ""}.` });
    }
  };
  const fresh = prev ? prev.exams.filter((e) => !e.existing).length : 0;
  const pick = (f: File | null) => { setFile(f); setPrev(null); if (f) void send("preview", f); };

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
      <div className="space-y-4">
        <section className="card grid gap-4 p-5 sm:grid-cols-2">
          <div className="sm:col-span-2"><label className="label" htmlFor="ch">Câu hỏi của đề thuộc chương</label>
            <select id="ch" className="input" value={chapterId} onChange={(e) => { setChapterId(e.target.value); if (file) void send("preview", file, e.target.value); }}>
              {chapters.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
            <p className="mt-1 text-xs text-slate-500">Câu của đề nằm trong nhóm “Đề thi” của chương, không hiện ở phần luyện chuyên đề.</p></div>
          <div><label className="label" htmlFor="du">Thời gian làm bài (phút)</label>
            <input id="du" type="number" min={5} max={300} className="input" value={duration} onChange={(e) => setDuration(Number(e.target.value))} /></div>
          <div><label className="label" htmlFor="lv">Mức độ mặc định</label>
            <select id="lv" className="input" value={level} onChange={(e) => setLevel(Number(e.target.value))}>{[1, 2, 3, 4].map((l) => <option key={l} value={l}>{l}. {LEVEL_LABEL[l]}</option>)}</select></div>
          <label className="flex items-center gap-2 text-sm text-slate-700 sm:col-span-2">
            <input type="checkbox" checked={published} onChange={(e) => setPublished(e.target.checked)} className="size-4" />
            Xuất bản ngay (học sinh thấy đề trong mục Đề thi)
          </label>
          <div onClick={() => input.current?.click()} role="button" tabIndex={0} onKeyDown={(e) => e.key === "Enter" && input.current?.click()}
            onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); pick(e.dataTransfer.files[0] ?? null); }}
            className="flex cursor-pointer items-center gap-4 rounded-xl border-2 border-dashed border-slate-300 px-5 py-6 transition hover:border-slate-400 hover:bg-slate-50 sm:col-span-2">
            <FileText className="size-9 shrink-0 text-slate-400" />
            <div className="min-w-0"><p className="truncate font-medium text-slate-800">{file ? file.name : "Kéo thả file .docx (một hoặc nhiều đề) vào đây hoặc bấm để chọn"}</p>
              <p className="text-xs text-slate-500">Hệ thống đọc và cho xem trước, chưa ghi gì. File trên ~4MB có thể không gửi được qua web.</p></div>
            <input ref={input} type="file" accept=".docx" className="hidden" onChange={(e) => { const f = e.target.files?.[0] ?? null; e.target.value = ""; pick(f); }} />
          </div>
        </section>

        {busy && <p className="text-sm text-slate-500">Đang đọc file…</p>}
        {msg && (
          <div className={`flex items-start gap-2 rounded-lg px-4 py-3 text-sm ${msg.ok ? "bg-emerald-50 text-emerald-800" : "bg-rose-50 text-rose-700"}`} role="status">
            {msg.ok ? <CheckCircle2 className="mt-0.5 size-4" /> : <AlertTriangle className="mt-0.5 size-4" />}
            <span>{msg.text} {msg.ok && <Link className="link" href="/admin/exams">Xem danh sách đề →</Link>}</span>
          </div>
        )}

        {prev && (
          <section className="space-y-4">
            {prev.warnings.length > 0 && (
              <ul className="max-h-64 space-y-1 overflow-y-auto rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
                {prev.warnings.map((w, i) => <li key={i}>• {w.exam}{w.part ? ` · ${{ mcq: "Phần I", tf: "Phần II", numeric: "Phần III" }[w.part]}` : ""}{w.number ? ` câu ${w.number}` : ""}: {w.message}</li>)}
              </ul>
            )}
            <div className="card overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-slate-50 text-left text-xs text-slate-500">
                  <tr><th className="px-4 py-2">Đề</th><th className="px-2 py-2 text-center">I</th><th className="px-2 py-2 text-center">II</th><th className="px-2 py-2 text-center">III</th><th className="px-4 py-2">Đáp án</th></tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {prev.exams.map((e) => (
                    <tr key={e.title} className={e.existing ? "opacity-50" : ""}>
                      <td className="px-4 py-2 font-medium text-slate-900">{e.title} {e.existing && <Badge tone="amber">Đã có – bỏ qua</Badge>}</td>
                      <td className="px-2 py-2 text-center tabular-nums">{e.counts.mcq}</td>
                      <td className="px-2 py-2 text-center tabular-nums">{e.counts.tf}</td>
                      <td className="px-2 py-2 text-center tabular-nums">{e.counts.numeric}</td>
                      <td className="px-4 py-2 font-mono text-xs leading-relaxed text-slate-600">
                        <div>I: {e.answers.mcq}</div><div>II: {e.answers.tf.join(" · ")}</div><div>III: {e.answers.numeric.join(" · ")}</div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <button className="btn" disabled={busy || fresh === 0} onClick={() => send("commit")}><Upload className="size-4" />Tạo {fresh} đề thi ({duration} phút)</button>
          </section>
        )}
      </div>

      <aside className="card h-fit p-5 text-sm lg:sticky lg:top-24">
        <h2 className="mb-3 font-semibold text-slate-900">Cấu trúc file đề được nhận</h2>
        <dl className="space-y-2.5">
          {FORMAT.map(([k, v]) => <div key={k}><dt className="font-medium text-slate-800">{k}</dt><dd className="text-slate-500">{v}</dd></div>)}
        </dl>
        <p className="mt-4 rounded-lg bg-slate-50 p-3 text-xs text-slate-500">Nhập lại cùng file sẽ bỏ qua đề đã có (trùng tên). Câu trùng ảnh với câu đã có được dùng lại.</p>
      </aside>
    </div>
  );
}
