"use client";
import Link from "next/link";
import { useRef, useState } from "react";
import { AlertCircle, CheckCircle2, Download, FileSpreadsheet, Upload } from "lucide-react";
import { Badge, TYPE_LABEL } from "../ui";

interface Preview { totalRows: number; valid: number; errors: { row: number; field: string; message: string }[]; preview: { row: number; type: keyof typeof TYPE_LABEL; level: number; statement: string }[] }

const COLUMNS: [string, string][] = [
  ["type", "mcq · tf · numeric (hoặc: trắc nghiệm, đúng sai, trả lời ngắn)"],
  ["chapter", "Mã chương (vd: dong-hoc) hoặc tên đầy đủ"],
  ["level", "1 – 4"],
  ["statement", "Đề bài, công thức đặt trong $...$"],
  ["a, b, c, d", "4 phương án (trắc nghiệm) hoặc 4 ý (đúng/sai)"],
  ["answer", "A–D · ĐSĐS · số"],
  ["tolerance, tolerance_type", "Dung sai cho câu số: abs (±) hoặc rel (%)"],
  ["unit, explanation", "Đơn vị và lời giải (không bắt buộc)"],
];

function Step({ n, title, done, children }: { n: number; title: string; done: boolean; children: React.ReactNode }) {
  return (
    <section className="card p-5">
      <div className="mb-3 flex items-center gap-3">
        <span className={`grid size-7 place-items-center rounded-full text-sm font-semibold ${done ? "bg-emerald-500 text-white" : "bg-brand-600 text-white"}`}>{done ? <CheckCircle2 className="size-4" /> : n}</span>
        <h2 className="font-semibold text-slate-900">{title}</h2>
      </div>
      {children}
    </section>
  );
}

export function ImportForm() {
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [prev, setPrev] = useState<Preview | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [drag, setDrag] = useState(false);

  const send = async (mode: "preview" | "commit", skipInvalid = false, f = file) => {
    if (!f) return;
    setBusy(true);
    const fd = new FormData();
    fd.set("file", f); fd.set("mode", mode); fd.set("skipInvalid", String(skipInvalid));
    const res = await fetch("/api/admin/questions/import", { method: "POST", body: fd });
    const j = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) { setMsg({ ok: false, text: j.error ?? "Có lỗi xảy ra" }); return; }
    if (mode === "preview") { setPrev(j); setMsg(null); }
    else { setMsg({ ok: true, text: `Đã nhập ${j.inserted} câu hỏi${j.skipped ? `, bỏ qua ${j.skipped} dòng lỗi` : ""}.` }); setPrev(null); setFile(null); }
  };
  const pick = (f: File | null) => { setFile(f); setPrev(null); setMsg(null); if (f) void send("preview", false, f); };
  const errRows = prev ? new Set(prev.errors.map((e) => e.row)).size : 0;

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
      <div className="space-y-4">
        <Step n={1} title="Tải file mẫu" done={false}>
          <p className="mb-3 text-sm text-slate-500">File mẫu có sẵn 3 câu ví dụ cho 3 dạng. Giữ nguyên hàng tiêu đề, mỗi câu một dòng.</p>
          <a className="btn-secondary" href="/api/admin/questions/template"><Download className="size-4" />Tải file mẫu (.xlsx)</a>
        </Step>

        <Step n={2} title="Chọn file của bạn" done={!!file}>
          <div onDragOver={(e) => { e.preventDefault(); setDrag(true); }} onDragLeave={() => setDrag(false)}
            onDrop={(e) => { e.preventDefault(); setDrag(false); pick(e.dataTransfer.files[0] ?? null); }}
            onClick={() => input.current?.click()} role="button" tabIndex={0} onKeyDown={(e) => e.key === "Enter" && input.current?.click()}
            className={`flex cursor-pointer flex-col items-center rounded-xl border-2 border-dashed px-6 py-10 text-center transition ${drag ? "border-brand-500 bg-brand-50" : "border-slate-300 hover:border-slate-400 hover:bg-slate-50"}`}>
            <FileSpreadsheet className="size-10 text-slate-400" />
            {file ? <p className="mt-3 font-medium text-slate-900">{file.name}</p> : <p className="mt-3 font-medium text-slate-700">Kéo thả file vào đây hoặc bấm để chọn</p>}
            <p className="mt-1 text-xs text-slate-500">Định dạng .xlsx, tối đa 5MB / 2000 dòng</p>
            <input ref={input} type="file" accept=".xlsx" className="hidden" onChange={(e) => { pick(e.target.files?.[0] ?? null); e.target.value = ""; }} />
          </div>
        </Step>

        <Step n={3} title="Kiểm tra và nhập" done={!!msg?.ok}>
          {busy && <p className="text-sm text-slate-500">Đang xử lý…</p>}
          {msg && (
            <div className={`flex items-start gap-2 rounded-lg px-4 py-3 text-sm ${msg.ok ? "bg-emerald-50 text-emerald-800" : "bg-rose-50 text-rose-700"}`} role="status">
              {msg.ok ? <CheckCircle2 className="mt-0.5 size-4" /> : <AlertCircle className="mt-0.5 size-4" />}
              <span>{msg.text} {msg.ok && <Link href="/admin" className="link">Xem ngân hàng câu hỏi →</Link>}</span>
            </div>
          )}
          {!prev && !busy && !msg && <p className="text-sm text-slate-500">Chọn file ở bước 2, hệ thống sẽ tự kiểm tra.</p>}
          {prev && (
            <div className="space-y-4">
              <div className="grid grid-cols-3 gap-3 text-center">
                <div className="rounded-lg bg-slate-50 py-3"><p className="text-2xl font-bold">{prev.totalRows}</p><p className="text-xs text-slate-500">dòng dữ liệu</p></div>
                <div className="rounded-lg bg-emerald-50 py-3"><p className="text-2xl font-bold text-emerald-600">{prev.valid}</p><p className="text-xs text-slate-500">hợp lệ</p></div>
                <div className={`rounded-lg py-3 ${errRows ? "bg-rose-50" : "bg-slate-50"}`}><p className={`text-2xl font-bold ${errRows ? "text-rose-600" : ""}`}>{errRows}</p><p className="text-xs text-slate-500">dòng lỗi</p></div>
              </div>
              {prev.errors.length > 0 && (
                <div className="max-h-72 overflow-auto rounded-lg border border-rose-200">
                  <table className="w-full text-sm">
                    <thead className="sticky top-0 bg-rose-50 text-left text-xs text-rose-700"><tr><th className="px-3 py-2">Dòng</th><th className="px-3 py-2">Cột</th><th className="px-3 py-2">Lỗi</th></tr></thead>
                    <tbody className="divide-y divide-rose-100">{prev.errors.map((e, i) => <tr key={i}><td className="px-3 py-1.5 font-mono">{e.row}</td><td className="px-3 py-1.5"><code className="rounded bg-slate-100 px-1">{e.field}</code></td><td className="px-3 py-1.5">{e.message}</td></tr>)}</tbody>
                  </table>
                </div>
              )}
              {prev.preview.length > 0 && (
                <details className="rounded-lg border border-slate-200" open={prev.errors.length === 0}>
                  <summary className="cursor-pointer px-3 py-2 text-sm font-medium text-slate-700">Các dòng hợp lệ ({prev.valid})</summary>
                  <ul className="max-h-60 divide-y divide-slate-100 overflow-auto text-sm">
                    {prev.preview.map((p) => <li key={p.row} className="flex gap-3 px-3 py-1.5"><span className="w-10 shrink-0 font-mono text-slate-400">{p.row}</span><Badge>{TYPE_LABEL[p.type]}</Badge><span className="truncate">{p.statement}</span></li>)}
                  </ul>
                </details>
              )}
              <div className="flex flex-wrap gap-2">
                <button className="btn" disabled={busy || prev.errors.length > 0 || prev.valid === 0} onClick={() => send("commit")}><Upload className="size-4" />Nhập {prev.valid} câu</button>
                {prev.errors.length > 0 && prev.valid > 0 && <button className="btn-secondary" disabled={busy} onClick={() => send("commit", true)}>Bỏ qua {errRows} dòng lỗi, nhập {prev.valid} câu</button>}
              </div>
              {prev.errors.length > 0 && <p className="text-xs text-slate-500">Mặc định chỉ nhập khi file không còn lỗi, để tránh nhập thiếu mà không biết.</p>}
            </div>
          )}
        </Step>
      </div>

      <aside className="card h-fit p-5 text-sm lg:sticky lg:top-24">
        <h2 className="mb-3 font-semibold text-slate-900">Các cột trong file</h2>
        <dl className="space-y-2.5">
          {COLUMNS.map(([k, v]) => <div key={k}><dt><code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs font-semibold text-slate-800">{k}</code></dt><dd className="mt-0.5 text-slate-500">{v}</dd></div>)}
        </dl>
      </aside>
    </div>
  );
}
