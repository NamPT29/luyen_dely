import { notFound, redirect } from "next/navigation";
import { HttpError } from "@/lib/http";
import { pageUser } from "@/lib/pages";
import { ctx } from "@/lib/server";
import { getAttemptView } from "@/services/attempts";
import { AttemptRunner } from "@/components/attempt/AttemptRunner";

export const dynamic = "force-dynamic";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const u = await pageUser();
  const { id } = await params;
  // Chi truyen AttemptView (DTO da loc) xuong client.
  const view = await getAttemptView(ctx(), u.id, id).catch((e) => {
    if (e instanceof HttpError && e.status === 403) redirect("/");
    if (e instanceof HttpError && e.status === 404) notFound();
    throw e;
  });
  return <AttemptRunner initial={view} />;
}
