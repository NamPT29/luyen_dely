"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";

/** Nut tao luot lam bai (luyen tap / thi) roi chuyen vao trang lam bai. */
export function StartButton({ body, className = "btn", children, busyText = "Đang mở…", onError }: {
  body: object; className?: string; children: React.ReactNode; busyText?: string; onError?: (msg: string) => void;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const go = async () => {
    setBusy(true); setErr("");
    const r = await fetch("/api/attempts", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    const j = await r.json().catch(() => ({}));
    if (r.ok) { router.push(`/attempts/${j.id}`); return; }
    const msg = j.error ?? "Có lỗi xảy ra, thử lại sau";
    setBusy(false); setErr(msg); onError?.(msg);
  };
  return (
    <>
      <button type="button" className={className} disabled={busy} onClick={go}>{busy ? busyText : children}</button>
      {err && !onError && <span className="mt-1 block text-xs text-rose-600" role="alert">{err}</span>}
    </>
  );
}
