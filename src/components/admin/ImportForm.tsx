"use client";
import { useState } from "react";

interface Preview { totalRows: number; valid: number; errors: { row: number; field: string; message: string }[]; preview: { row: number; type: string; level: number; statement: string }[] }

export function ImportForm() {
  const [file, setFile] = useState<File | null>(null);
  const [prev, setPrev] = useState<Preview | null>(null);
  const [msg, setMsg] = useState("");
  const send = async (mode: "preview" | "commit", skipInvalid = false) => {
    if (!file) return;
    const fd = new FormData();
    fd.set("file", file); fd.set("mode", mode); fd.set("skipInvalid", String(skipInvalid));
    const res = await fetch("/api/admin/questions/import", { method: "POST", body: fd });
    const j = await res.json();
    if (!res.ok) { setMsg(j.error); return; }
    if (mode === "preview") { setPrev(j); setMsg(""); } else { setMsg(`Đã nhập ${j.inserted} câu, bỏ qua ${j.skipped}.`); setPrev(null); }
  };
  return (
    <div className="card space-y-3">
      <h1 className="font-semibold">Nhập câu hỏi từ Excel</h1>
      <a className="text-sm text-blue-600 underline" href="/api/admin/questions/template">Tải file mẫu</a>
      <div className="flex gap-2">
        <input type="file" accept=".xlsx" onChange={(e) => { setFile(e.target.files?.[0] ?? null); setPrev(null); setMsg(""); }} />
        <button className="btn" disabled={!file} onClick={() => send("preview")}>Xem trước</button>
      </div>
      {msg && <p className="text-sm">{msg}</p>}
      {prev && (
        <div className="space-y-2 text-sm">
          <p>{prev.totalRows} dòng: <b>{prev.valid}</b> hợp lệ, <b className={prev.errors.length ? "text-red-600" : ""}>{new Set(prev.errors.map((e) => e.row)).size}</b> dòng lỗi.</p>
          {prev.errors.length > 0 && <ul className="max-h-60 overflow-auto rounded bg-red-50 p-2">{prev.errors.map((e, i) => <li key={i}>Dòng {e.row} · cột <code>{e.field}</code>: {e.message}</li>)}</ul>}
          <ul className="max-h-40 overflow-auto">{prev.preview.map((p) => <li key={p.row}>Dòng {p.row} · {p.type} · mức {p.level} · {p.statement.slice(0, 80)}</li>)}</ul>
          <div className="flex gap-2">
            <button className="btn" disabled={prev.errors.length > 0 || prev.valid === 0} onClick={() => send("commit")}>Nhập tất cả</button>
            {prev.errors.length > 0 && prev.valid > 0 && <button className="btn-ghost" onClick={() => confirm("Bỏ qua các dòng lỗi và nhập phần còn lại?") && send("commit", true)}>Nhập phần hợp lệ, bỏ dòng lỗi</button>}
          </div>
        </div>
      )}
    </div>
  );
}
