import { pageUser } from "@/lib/pages";
import { ctx } from "@/lib/server";
import { wrongNotebook } from "@/services/attempts";
import { MathText } from "@/components/Math";
import { formatKey } from "@/components/AttemptRunner";

export const dynamic = "force-dynamic";

export default async function Page() {
  const u = await pageUser();
  const rows = await wrongNotebook(ctx(), u.id);
  return (
    <div className="space-y-3">
      <h1 className="text-lg font-semibold">Sổ câu sai ({rows.length})</h1>
      {rows.map((r) => (
        <div key={r.questionId} className="card space-y-1 text-sm">
          <MathText text={r.content.statement} />
          <p>Đáp án: <b>{formatKey(r.answerKey)}</b> · Kết quả lần gần nhất: {r.result.status}</p>
          {r.explanation && <MathText text={r.explanation} className="block text-slate-700" />}
        </div>
      ))}
    </div>
  );
}
