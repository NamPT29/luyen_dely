import { chapterLabel } from "@/db/chapters";
import type { Metadata } from "next";
import { pageAdmin } from "@/lib/pages";
import { ctx } from "@/lib/server";
import { listChapters } from "@/services/questions";
import { WordImportForm } from "@/components/admin/WordImportForm";
import { ImportTabs } from "@/components/admin/ImportTabs";
import { PageHeader } from "@/components/ui";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Nhập tài liệu chuyên đề" };

export default async function Page() {
  await pageAdmin();
  const chapters = await listChapters(ctx());
  return (
    <div>
      <PageHeader title="Nhập tài liệu chuyên đề từ Word" description="Mỗi tiêu đề “Dạng …” thành một chuyên đề; ảnh đề + dòng “Câu N. Lời giải (đáp án…: X)” thành một câu, giữ đúng thứ tự trong tài liệu." />
      <ImportTabs active="word" />
      <WordImportForm chapters={chapters.map((c) => ({ id: c.id, name: chapterLabel(c) }))} />
    </div>
  );
}
