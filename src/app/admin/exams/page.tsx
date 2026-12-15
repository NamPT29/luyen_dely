import { pageAdmin } from "@/lib/pages";
import { ctx } from "@/lib/server";
import { listChapters } from "@/services/questions";
import { listExams } from "@/services/exams";
import { ExamAdmin } from "@/components/admin/ExamAdmin";

export const dynamic = "force-dynamic";

export default async function Page() {
  await pageAdmin();
  const c = ctx();
  const [chapters, exams] = await Promise.all([listChapters(c), listExams(c, { publishedOnly: false })]);
  return <ExamAdmin chapters={chapters.map((x) => ({ id: x.id, name: x.name }))} exams={exams.map((e) => ({ id: e.id, title: e.title, durationMinutes: e.durationMinutes, published: e.published }))} />;
}
