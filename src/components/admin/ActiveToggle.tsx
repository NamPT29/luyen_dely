"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Eye, EyeOff } from "lucide-react";

export function ActiveToggle({ id, active }: { id: string; active: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  return (
    <button className="btn-ghost btn-sm" disabled={busy} onClick={async () => {
      setBusy(true);
      await fetch(`/api/admin/questions/${id}`, { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ active: !active }) });
      router.refresh();
      setBusy(false);
    }}>{active ? <><EyeOff className="size-3.5" />Ẩn</> : <><Eye className="size-3.5" />Hiện</>}</button>
  );
}
