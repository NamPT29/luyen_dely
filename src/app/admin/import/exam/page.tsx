import { chapterLabel } from "@/db/chapters";
import type { Metadata } from "next";
import { pageAdmin } from "@/lib/pages";
import { ctx } from "@/lib/server";
import { listChapters } from "@/services/questions";
import { ExamImportForm } from "@/components/admin/ExamImportForm";
import { ImportTabs } from "@/components/admin/ImportTabs";
import { PageHeader } from "@/components/ui";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Nhập đề thi" };

export default async function Page() {
  await pageAdmin();
  const chapters = await listChapters(ctx());
  return (
    <div>
      <PageHeader title="Nhập đề thi từ Word" description="Mỗi tiêu đề “ĐỀ … – SỐ …” thành một đề thi có hẹn giờ, giữ đúng thứ tự câu Phần I, II, III." />
      <ImportTabs active="exam" />
      <ExamImportForm chapters={chapters.map((c) => ({ id: c.id, name: chapterLabel(c) }))} />
    </div>
  );
}
