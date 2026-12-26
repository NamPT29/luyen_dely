import { chapterLabel } from "@/db/chapters";
import { pageAdmin } from "@/lib/pages";
import { ctx } from "@/lib/server";
import { listChapters } from "@/services/questions";
import { QuestionForm } from "@/components/admin/QuestionForm";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Thêm câu hỏi" };

export default async function Page() {
  await pageAdmin();
  return <QuestionForm chapters={(await listChapters(ctx())).map((c) => ({ id: c.id, name: chapterLabel(c) }))} />;
}
