import { handle, readJson } from "@/lib/http";
import { ctx } from "@/lib/server";
import { requireAdmin } from "@/lib/session";
import { createQuestion, listQuestions } from "@/services/questions";

export const GET = handle(async (req: Request) => {
  await requireAdmin();
  const p = new URL(req.url).searchParams;
  const type = p.get("type");
  return listQuestions(ctx(), {
    chapterId: p.get("chapterId") ?? undefined,
    level: p.get("level") ? Number(p.get("level")) : undefined,
    type: type === "mcq" || type === "tf" || type === "numeric" ? type : undefined,
    active: p.get("active") == null ? undefined : p.get("active") === "true",
    limit: p.get("limit") ? Number(p.get("limit")) : undefined,
    offset: p.get("offset") ? Number(p.get("offset")) : undefined,
    search: p.get("search") ?? undefined,
  });
});

export const POST = handle(async (req: Request) => {
  await requireAdmin();
  return { id: await createQuestion(ctx(), await readJson(req)) };
});
