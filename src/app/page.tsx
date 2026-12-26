import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/session";
import { ctx } from "@/lib/server";
import { preferredGrade } from "@/lib/grade";
import { gradeCounts, studentDashboard } from "@/services/dashboard";
import { Home } from "@/components/student/Home";

export const dynamic = "force-dynamic";

export default async function Page() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const c = ctx();
  const [data, counts] = await Promise.all([studentDashboard(c, user.id), gradeCounts(c)]);
  const grade = await preferredGrade((g) => { const x = counts.find((k) => k.grade === g); return !!x && (x.questions > 0 || x.exams > 0); });
  return <Home name={user.name} data={data} counts={counts} grade={grade} />;
}
