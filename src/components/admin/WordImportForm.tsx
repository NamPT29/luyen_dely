"use client";
import Link from "next/link";
import { useRef, useState } from "react";
import { AlertTriangle, CheckCircle2, ChevronDown, FileText, Upload } from "lucide-react";
import type { TopicImportPreview } from "@/services/topics";
import { Badge, LEVEL_LABEL } from "../ui";

const FORMAT = [
  ["Tiêu đề Heading 1", "“Dạng 1. …” → một chuyên đề"],
  ["Tiêu đề Heading 2", "“6.1. Vật thả rơi” → chuyên đề con “Dạng 6.1. …”"],
  ["Kiểu 1 – đề là ảnh chụp", "Ảnh đề (lời dẫn + 4 phương án), ngay dưới là dòng “Câu N. Lời giải (đáp án…: B)” hoặc “Lời giải (đáp án…: B)”, rồi lời giải"],
  ["Kiểu 2 – đề gõ chữ", "“Câu N. lời dẫn” (có thể kèm hình), “A. …” đến “D. …”, dòng “Đáp án: B”, rồi “Giải: …”"],
  ["Heading 2 khác", "“A. LÝ THUYẾT”, “B. CÂU HỎI…” không tạo chuyên đề mới; phần lý thuyết bỏ qua"],
  ["Câu Đúng/Sai", "“Lời giải (đáp án: a Đ; b S; c S; d Đ)” → câu đúng/sai 4 ý, chấm lũy tiến"],
  ["Tiêu đề tài liệu", "Kiểu Title “Chương 1 – Bài 2: …” → thêm “Bài 2. …” vào trước tên chuyên đề, không trùng giữa các bài"],
  ["Thiếu đáp án", "Lấy “Chọn B” cuối lời giải; dòng “Lưu ý: câu này mình tự giải…” được bỏ"],
  ["Câu tự luận", "Bỏ qua (chưa hỗ trợ chấm tự luận)"],
];

export function WordImportForm({ chapters }: { chapters: { id: string; name: string }[] }) {
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [chapterId, setChapterId] = useState(chapters.find((c) => /động học/i.test(c.name))?.id ?? chapters[0]?.id ?? "");
  const [level, setLevel] = useState(2);
  const [kind, setKind] = useState<"qualitative" | "quantitative">("quantitative");
  const [prev, setPrev] = useState<TopicImportPreview | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState<string | null>(null);

  const send = async (mode: "preview" | "commit", f = file, ch = chapterId, k = kind) => {
    if (!f) return;
    setBusy(true); setMsg(null);
    const fd = new FormData();
    fd.set("file", f); fd.set("mode", mode); fd.set("chapterId", ch); fd.set("level", String(level)); fd.set("kind", k);
    const r = await fetch("/api/admin/topics/import", { method: "POST", body: fd });
    const j = await r.json().catch(() => ({}));
    setBusy(false);
    if (!r.ok) return setMsg({ ok: false, text: j.error ?? "Có lỗi xảy ra" });
    if (mode === "preview") { setPrev(j); setOpen(j.topics?.[0]?.title ?? null); }
    else { setPrev(null); setFile(null); setMsg({ ok: true, text: `Đã nhập ${j.inserted} câu${j.topicsCreated ? `, tạo ${j.topicsCreated} chuyên đề mới` : ""}${j.duplicates ? `, bỏ qua ${j.duplicates} câu đã có` : ""}.` }); }
  };
  const fresh = prev ? prev.total - prev.duplicates : 0;

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
      <div className="space-y-4">
        <section className="card grid gap-4 p-5 sm:grid-cols-[1fr_180px]">
          <div><label className="label" htmlFor="ch">Nhập vào chương</label>
            <select id="ch" className="input" value={chapterId} onChange={(e) => { setChapterId(e.target.value); if (file) void send("preview", file, e.target.value); }}>
              {chapters.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select></div>
          <div><label className="label" htmlFor="lv">Mức độ mặc định</label>
            <select id="lv" className="input" value={level} onChange={(e) => setLevel(Number(e.target.value))}>{[1, 2, 3, 4].map((l) => <option key={l} value={l}>{l}. {LEVEL_LABEL[l]}</option>)}</select></div>
          <div className="sm:col-span-2">
            <p className="label">Loại câu hỏi</p>
            <div className="grid gap-2 sm:grid-cols-2" role="radiogroup" aria-label="Loại câu hỏi">
              {([
                ["qualitative", "Câu hỏi định tính", "Giải thích hiện tượng, nhận biết, so sánh – không cần tính toán"],
                ["quantitative", "Câu hỏi định lượng", "Bài tập tính toán, áp dụng công thức, bấm máy"],
              ] as const).map(([k, label, hint]) => (
                <button key={k} type="button" role="radio" aria-checked={kind === k}
                  onClick={() => { setKind(k); if (file) void send("preview", file, chapterId, k); }}
                  className={`rounded-lg border px-4 py-3 text-left transition ${kind === k ? "border-brand-500 bg-brand-50 ring-1 ring-brand-500" : "border-slate-200 hover:border-slate-300"}`}>
                  <span className="flex items-center gap-2 font-medium text-slate-900">
                    <span className={`size-4 rounded-full border-2 ${kind === k ? "border-brand-600 bg-brand-600 ring-2 ring-white ring-inset" : "border-slate-300"}`} />{label}
                  </span>
                  <span className="mt-0.5 block pl-6 text-xs text-slate-500">{hint}</span>
                </button>
              ))}
            </div>
          </div>
          <div onClick={() => input.current?.click()} role="button" tabIndex={0} onKeyDown={(e) => e.key === "Enter" && input.current?.click()}
            onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); const f = e.dataTransfer.files[0] ?? null; setFile(f); setPrev(null); if (f) void send("preview", f); }}
            className="flex cursor-pointer items-center gap-4 rounded-xl border-2 border-dashed border-slate-300 px-5 py-6 transition hover:border-slate-400 hover:bg-slate-50 sm:col-span-2">
            <FileText className="size-9 shrink-0 text-slate-400" />
            <div className="min-w-0"><p className="truncate font-medium text-slate-800">{file ? file.name : "Kéo thả file .docx vào đây hoặc bấm để chọn"}</p><p className="text-xs text-slate-500">Tối đa 25MB. Hệ thống đọc và cho xem trước, chưa ghi gì.</p></div>
            <input ref={input} type="file" accept=".docx" className="hidden" onChange={(e) => { const f = e.target.files?.[0] ?? null; e.target.value = ""; setFile(f); setPrev(null); if (f) void send("preview", f); }} />
          </div>
        </section>

        {busy && <p className="text-sm text-slate-500">Đang đọc file…</p>}
        {msg && (
          <div className={`flex items-start gap-2 rounded-lg px-4 py-3 text-sm ${msg.ok ? "bg-emerald-50 text-emerald-800" : "bg-rose-50 text-rose-700"}`} role="status">
            {msg.ok ? <CheckCircle2 className="mt-0.5 size-4" /> : <AlertTriangle className="mt-0.5 size-4" />}
            <span>{msg.text} {msg.ok && <Link className="link" href={`/chapters/${chapterId}`}>Xem trang chương →</Link>}</span>
          </div>
        )}

        {prev && (
          <section className="space-y-4">
            <div className="grid grid-cols-3 gap-3 text-center">
              <div className="card py-3"><p className="text-2xl font-bold">{prev.topics.length}</p><p className="text-xs text-slate-500">chuyên đề</p></div>
              <div className="card py-3"><p className="text-2xl font-bold text-emerald-600">{fresh}</p><p className="text-xs text-slate-500">câu sẽ nhập</p></div>
              <div className="card py-3"><p className={`text-2xl font-bold ${prev.warnings.length ? "text-amber-600" : ""}`}>{prev.warnings.length + prev.duplicates}</p><p className="text-xs text-slate-500">bỏ qua</p></div>
            </div>
            {(prev.warnings.length > 0 || prev.duplicates > 0) && (
              <ul className="space-y-1 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
                {prev.duplicates > 0 && <li>• {prev.duplicates} câu đã có trong ngân hàng (nhập trước đó) – sẽ bỏ qua.</li>}
                {prev.warnings.map((w, i) => <li key={i}>• {w.topic} · Câu {w.number}: {w.message}</li>)}
                {prev.skippedNotes > 0 && <li className="text-amber-700">• Đã bỏ {prev.skippedNotes} dòng ghi chú “Lưu ý: câu này mình tự giải…” khỏi lời giải.</li>}
              </ul>
            )}
            {prev.topics.map((t) => (
              <div key={t.title} className="card overflow-hidden">
                <button className="flex w-full items-center gap-3 px-5 py-4 text-left" onClick={() => setOpen(open === t.title ? null : t.title)} aria-expanded={open === t.title}>
                  <span className="flex-1 font-semibold text-slate-900">{t.title}</span>
                  {t.existing && <Badge tone="amber">Đã có – thêm câu mới</Badge>}
                  <Badge tone="brand">{t.questions.length} câu</Badge>
                  <ChevronDown className={`size-4 text-slate-400 transition ${open === t.title ? "rotate-180" : ""}`} />
                </button>
                {open === t.title && (
                  <ul className="divide-y divide-slate-100 border-t border-slate-100">
                    {t.questions.map((q) => (
                      <li key={q.number} className={`grid gap-3 px-5 py-4 md:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] ${q.duplicate ? "opacity-50" : ""}`}>
                        <div>
                          <p className="mb-2 flex items-center gap-2 text-sm font-semibold">Câu {q.number} {q.type === "tf" && <Badge tone="violet">Đúng/Sai</Badge>}{q.type === "numeric" && <Badge tone="amber">Trả lời ngắn</Badge>}<Badge tone="green">Đáp án {q.answer}</Badge>{q.duplicate && <Badge>Đã có</Badge>}</p>
                          {q.statement && <p className="text-sm whitespace-pre-line text-slate-800">{q.statement}</p>}
                          {q.image && (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img src={q.image} alt={`Câu ${q.number}`} className={`max-w-full rounded border border-slate-200 ${q.statement ? "mt-2 max-h-48" : ""}`} />
                          )}
                          {q.options.some(Boolean) && (
                            <ol className="mt-2 grid gap-1 text-sm text-slate-700 sm:grid-cols-2">
                              {q.options.map((o, i) => (
                                <li key={i} className={i === "ABCD".indexOf(q.answer) ? "font-semibold text-emerald-700" : ""}><b>{"ABCD"[i]}.</b> {o}</li>
                              ))}
                            </ol>
                          )}
                        </div>
                        <p className="text-xs leading-relaxed whitespace-pre-line text-slate-600">{q.explanation || <i>Không có lời giải</i>}</p>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            ))}
            <div className="flex items-center gap-3">
              <button className="btn" disabled={busy || fresh === 0} onClick={() => send("commit")}><Upload className="size-4" />Nhập {fresh} câu {kind === "qualitative" ? "định tính" : "định lượng"} vào {chapters.find((c) => c.id === chapterId)?.name}</button>
              <span className="text-xs text-slate-500">Mức độ mặc định: {LEVEL_LABEL[level]} (sửa từng câu sau được)</span>
            </div>
          </section>
        )}
      </div>

      <aside className="card h-fit p-5 text-sm lg:sticky lg:top-24">
        <h2 className="mb-3 font-semibold text-slate-900">Cấu trúc file được nhận</h2>
        <dl className="space-y-2.5">
          {FORMAT.map(([k, v]) => <div key={k}><dt className="font-medium text-slate-800">{k}</dt><dd className="text-slate-500">{v}</dd></div>)}
        </dl>
        <p className="mt-4 rounded-lg bg-slate-50 p-3 text-xs text-slate-500">Nhập lại cùng file (hoặc file đã bổ sung câu) sẽ chỉ thêm câu mới, nhận biết câu đã có qua ảnh đề.</p>
      </aside>
    </div>
  );
}
