"use client";
import Link from "next/link";
import { useState } from "react";
import { Atom, BookOpenCheck, ClipboardList, NotebookPen, Timer } from "lucide-react";

const FEATURES = [
  { icon: ClipboardList, text: "Đề bám cấu trúc thi tốt nghiệp: trắc nghiệm, đúng/sai, trả lời ngắn" },
  { icon: Timer, text: "Phòng thi có đồng hồ, tự lưu bài, tự nộp khi hết giờ" },
  { icon: BookOpenCheck, text: "Chấm tự động, lời giải chi tiết từng câu" },
  { icon: NotebookPen, text: "Sổ câu sai để ôn lại đúng chỗ còn yếu" },
];

export function AuthForm({ mode }: { mode: "login" | "register" }) {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const isLogin = mode === "login";
  return (
    <div className="card mx-auto grid max-w-4xl overflow-hidden md:grid-cols-2">
      <div className="hidden flex-col justify-between bg-gradient-to-br from-brand-600 to-brand-900 p-10 text-white md:flex">
        <div>
          <div className="flex items-center gap-2 text-lg font-bold"><Atom className="size-6" /> Luyện Lý</div>
          <p className="mt-6 text-2xl leading-snug font-semibold">Luyện đúng dạng đề, hiểu chắc từng câu.</p>
        </div>
        <ul className="mt-10 space-y-4 text-sm text-brand-100">
          {FEATURES.map(({ icon: Icon, text }) => (
            <li key={text} className="flex gap-3"><Icon className="mt-0.5 size-5 shrink-0 text-white" />{text}</li>
          ))}
        </ul>
      </div>
      <form method="post" className="space-y-5 p-8 sm:p-10" onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true); setError("");
        const f = Object.fromEntries(new FormData(e.currentTarget));
        const res = await fetch(`/api/auth/${mode}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(f) });
        if (res.ok) location.href = "/";
        else { const j = await res.json().catch(() => ({})); setError(j.issues?.[0]?.message ?? j.error ?? "Có lỗi xảy ra"); setBusy(false); }
      }}>
        <div>
          <h1 className="text-2xl font-bold text-slate-900">{isLogin ? "Chào mừng trở lại" : "Tạo tài khoản học sinh"}</h1>
          <p className="mt-1 text-sm text-slate-500">{isLogin ? "Đăng nhập để tiếp tục luyện đề." : "Miễn phí, chỉ mất 30 giây."}</p>
        </div>
        {!isLogin && (
          <div><label className="label" htmlFor="name">Họ và tên</label><input id="name" name="name" required autoComplete="name" className="input" placeholder="Nguyễn Văn A" /></div>
        )}
        <div><label className="label" htmlFor="email">Email</label><input id="email" name="email" type="email" required autoComplete="email" className="input" placeholder="ban@email.com" /></div>
        <div>
          <label className="label" htmlFor="password">Mật khẩu</label>
          <input id="password" name="password" type="password" required minLength={isLogin ? 1 : 8} autoComplete={isLogin ? "current-password" : "new-password"} className="input" placeholder={isLogin ? "••••••••" : "Tối thiểu 8 ký tự"} />
        </div>
        {error && <p className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700" role="alert">{error}</p>}
        <button className="btn w-full py-2.5" disabled={busy}>{busy ? "Đang xử lý…" : isLogin ? "Đăng nhập" : "Tạo tài khoản"}</button>
        <p className="text-center text-sm text-slate-500">
          {isLogin ? <>Chưa có tài khoản? <Link href="/register" className="link">Đăng ký</Link></> : <>Đã có tài khoản? <Link href="/login" className="link">Đăng nhập</Link></>}
        </p>
      </form>
    </div>
  );
}
