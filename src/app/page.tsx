import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/session";
import { ctx } from "@/lib/server";
import { studentDashboard } from "@/services/dashboard";
import { Dashboard } from "@/components/Dashboard";

export const dynamic = "force-dynamic";

export default async function Home() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const data = await studentDashboard(ctx(), user.id);
  return <Dashboard name={user.name} data={data} />;
}
