import { notFound } from "next/navigation";
import { pageUser } from "@/lib/pages";
import { ctx } from "@/lib/server";
import { isGrade } from "@/lib/grade";
import { gradeCounts } from "@/services/dashboard";
import { GradeTabs } from "@/components/student/GradeTabs";
import { RememberGrade } from "@/components/student/RememberGrade";

export default async function Layout({ children, params }: { children: React.ReactNode; params: Promise<{ grade: string }> }) {
  await pageUser();
  const { grade } = await params;
  if (!isGrade(grade)) notFound();
  const counts = await gradeCounts(ctx());
  return (
    <div>
      <RememberGrade grade={Number(grade)} />
      <GradeTabs grade={Number(grade)} counts={counts} />
      {children}
    </div>
  );
}
