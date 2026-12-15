"use client";
import { useRouter } from "next/navigation";

export function ActiveToggle({ id, active }: { id: string; active: boolean }) {
  const router = useRouter();
  return (
    <button className="btn-ghost" onClick={async () => {
      await fetch(`/api/admin/questions/${id}`, { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ active: !active }) });
      router.refresh();
    }}>{active ? "Ẩn" : "Hiện"}</button>
  );
}
