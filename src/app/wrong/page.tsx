import type { Metadata } from "next";
import { BookMarked } from "lucide-react";
import { pageUser } from "@/lib/pages";
import { ctx } from "@/lib/server";
import { wrongNotebook } from "@/services/attempts";
import { EmptyState, PageHeader } from "@/components/ui";
import { WrongList } from "@/components/WrongList";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Sổ câu sai" };

export default async function Page() {
  const u = await pageUser();
  const rows = await wrongNotebook(ctx(), u.id);
  return (
    <div>
      <PageHeader title="Sổ câu sai" description="Các câu bạn làm sai hoặc chưa đủ điểm ở lần gần nhất. Làm đúng thì câu tự rời khỏi sổ." />
      {rows.length === 0
        ? <EmptyState icon={BookMarked} title="Sổ đang trống" description="Tuyệt vời! Chưa có câu nào cần ôn lại." action={{ href: "/", label: "Luyện thêm" }} />
        : <WrongList rows={rows} />}
    </div>
  );
}
