"use client";
import { useState } from "react";

export function AuthForm({ mode }: { mode: "login" | "register" }) {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <form className="card mx-auto max-w-sm space-y-3" onSubmit={async (e) => {
      e.preventDefault();
      setBusy(true); setError("");
      const f = Object.fromEntries(new FormData(e.currentTarget));
      const res = await fetch(`/api/auth/${mode}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(f) });
      if (res.ok) location.href = "/";
      else { setError((await res.json()).error ?? "Có lỗi xảy ra"); setBusy(false); }
    }}>
      <h1 className="text-lg font-semibold">{mode === "login" ? "Đăng nhập" : "Đăng ký học sinh"}</h1>
      {mode === "register" && <input name="name" required placeholder="Họ tên" className="input w-full" />}
      <input name="email" type="email" required placeholder="Email" className="input w-full" />
      <input name="password" type="password" required minLength={mode === "register" ? 8 : 1} placeholder="Mật khẩu" className="input w-full" />
      {error && <p className="text-sm text-red-600">{error}</p>}
      <button className="btn w-full" disabled={busy}>{mode === "login" ? "Đăng nhập" : "Tạo tài khoản"}</button>
    </form>
  );
}
