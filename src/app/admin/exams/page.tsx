import Link from "next/link";
import { chapterLabel } from "@/db/chapters";
import type { Metadata } from "next";
import { pageAdmin } from "@/lib/pages";
import { ctx } from "@/lib/server";
import { listChapters, questionCounts } from "@/services/questions";
import { listExams } from "@/services/exams";
import { getDefaultScoring } from "@/services/settings";
import { ExamAdmin } from "@/components/admin/ExamAdmin";
import { PageHeader } from "@/components/ui";
import { Upload } from "lucide-react";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Đề thi" };

export default async function Page() {
  await pageAdmin();
  const c = ctx();
  const [chapters, exams, counts, scoring] = await Promise.all([listChapters(c), listExams(c, { publishedOnly: false }), questionCounts(c), getDefaultScoring(c)]);
  return (
    <div>
      <PageHeader title="Đề thi" description="Tạo đề theo ma trận (chọn ngẫu nhiên theo chương, mức độ, dạng) hoặc chọn câu thủ công. Học sinh chỉ thấy đề đã công bố."
        actions={<Link href="/admin/import/exam" className="btn-secondary"><Upload className="size-4" />Nhập đề từ Word</Link>} />
      <ExamAdmin chapters={chapters.map((x) => ({ id: x.id, name: chapterLabel(x) }))} counts={counts.filter((r) => r.active).map(({ chapterId, level, type, n }) => ({ chapterId, level, type, n }))}
        points={scoring.points}
        exams={exams.map((e) => ({ id: e.id, title: e.title, durationMinutes: e.durationMinutes, published: e.published, questionCount: e.questionCount, createdAt: e.createdAt.toISOString(), grade: e.grade, term: e.term }))} />
    </div>
  );
}
