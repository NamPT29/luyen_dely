import { chapterLabel } from "@/db/chapters";
import { pageAdmin } from "@/lib/pages";
import { ctx } from "@/lib/server";
import { getQuestion, listChapters } from "@/services/questions";
import { QuestionForm, type QuestionFormInit } from "@/components/admin/QuestionForm";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Sửa câu hỏi" };

export const dynamic = "force-dynamic";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  await pageAdmin();
  const c = ctx();
  const q = await getQuestion(c, (await params).id);
  const chapters = (await listChapters(c)).map((x) => ({ id: x.id, name: chapterLabel(x) }));
  const k = q.answerKey, ct = q.content;
  const init: QuestionFormInit = {
    id: q.id, chapterId: q.chapterId, level: q.level, type: q.type, statement: ct.statement,
    texts: ct.type === "mcq" ? [...ct.options] : ct.type === "tf" ? [...ct.statements] : ["", "", "", ""],
    mcq: k.type === "mcq" ? k.correct : 0, tf: k.type === "tf" ? [...k.answers] : [true, true, true, true],
    answer: k.type === "numeric" ? String(k.answer) : "", tolKind: k.type === "numeric" ? k.tolerance.kind : "abs",
    tol: k.type === "numeric" ? String(k.tolerance.kind === "rel" ? k.tolerance.value * 100 : k.tolerance.value) : "0",
    unit: ct.type === "numeric" ? (ct.unit ?? "") : "", explanation: q.explanation ?? "", image: ct.image,
  };
  return <QuestionForm chapters={chapters} init={init} />;
}
