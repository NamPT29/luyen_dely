import { redirect } from "next/navigation";
import { pageUser } from "@/lib/pages";
import { ctx } from "@/lib/server";
import { preferredGrade } from "@/lib/grade";
import { gradeCounts } from "@/services/dashboard";

export const dynamic = "force-dynamic";

/** Menu "chuyen-de": mo dung lop hoc sinh dang chon. */
export default async function Page() {
  await pageUser();
  const counts = await gradeCounts(ctx());
  const grade = await preferredGrade((g) => { const c = counts.find((x) => x.grade === g); return !!c && (c.questions > 0 || c.exams > 0); });
  redirect(`/lop/${grade}/chuyen-de`);
}
