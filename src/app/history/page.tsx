import Link from "next/link";
import { pageUser } from "@/lib/pages";
import { ctx } from "@/lib/server";
import { listAttempts } from "@/services/attempts";

export const dynamic = "force-dynamic";

export default async function Page() {
  const u = await pageUser();
  const rows = await listAttempts(ctx(), u.id);
  return (
    <div className="space-y-2">
      <h1 className="text-lg font-semibold">Lịch sử làm bài</h1>
      {rows.length === 0 && <p className="text-slate-500">Chưa có bài nào.</p>}
      {rows.map((r) => (
        <Link key={r.id} href={`/attempts/${r.id}`} className="card flex justify-between hover:bg-slate-50">
          <span>{r.examTitle ?? "Luyện theo chương"} · {r.startedAt.toLocaleString("vi-VN")}</span>
          <span>{r.status === "submitted" ? `${r.score}/${r.maxScore}` : "Đang làm"}</span>
        </Link>
      ))}
    </div>
  );
}
