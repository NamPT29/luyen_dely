import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { HttpError } from "@/lib/http";
import { pageUser } from "@/lib/pages";
import { ctx } from "@/lib/server";
import { chapterOverview } from "@/services/topics";
import { ChapterTopics } from "@/components/ChapterTopics";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Chuyên đề" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const u = await pageUser();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const data = await chapterOverview(ctx(), u.id, id).catch((e) => {
    if (e instanceof HttpError && e.status === 404) notFound();
    throw e;
  });
  return <ChapterTopics data={data} />;
}
