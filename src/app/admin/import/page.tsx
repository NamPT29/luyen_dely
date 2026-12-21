import type { Metadata } from "next";
import { pageAdmin } from "@/lib/pages";
import { ImportForm } from "@/components/admin/ImportForm";
import { PageHeader } from "@/components/ui";
import { ImportTabs } from "@/components/admin/ImportTabs";

export const metadata: Metadata = { title: "Nhập câu hỏi từ Excel" };

export default async function Page() {
  await pageAdmin();
  return (
    <div>
      <PageHeader title="Nhập câu hỏi từ Excel" description="Xem trước và kiểm tra lỗi từng dòng trước khi ghi vào ngân hàng câu hỏi." />
      <ImportTabs active="excel" />
      <ImportForm />
    </div>
  );
}
