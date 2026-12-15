import Link from "next/link";
import { getCurrentUser } from "@/lib/session";
import { ctx } from "@/lib/server";
import { listChapters } from "@/services/questions";
import { listExams } from "@/services/exams";
import { Starter } from "@/components/Starter";

export const dynamic = "force-dynamic";

export default async function Home() {
  const user = await getCurrentUser();
  if (!user) return <p>Vui lòng <Link className="text-blue-600 underline" href="/login">đăng nhập</Link> hoặc <Link className="text-blue-600 underline" href="/register">đăng ký</Link>.</p>;
  const c = ctx();
  const [chapters, exams] = await Promise.all([listChapters(c), listExams(c, { publishedOnly: true })]);
  return <Starter chapters={chapters.map((x) => ({ id: x.id, name: x.name }))} exams={exams.map((e) => ({ id: e.id, title: e.title, durationMinutes: e.durationMinutes }))} />;
}
