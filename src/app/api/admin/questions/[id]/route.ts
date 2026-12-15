import { z } from "zod";
import { handle, readJson } from "@/lib/http";
import { ctx, type Params } from "@/lib/server";
import { requireAdmin } from "@/lib/session";
import { getQuestion, setQuestionActive, updateQuestion } from "@/services/questions";

export const GET = handle(async (_req: Request, { params }: Params<{ id: string }>) => {
  await requireAdmin();
  return getQuestion(ctx(), (await params).id);
});

export const PUT = handle(async (req: Request, { params }: Params<{ id: string }>) => {
  await requireAdmin();
  await updateQuestion(ctx(), (await params).id, await readJson(req));
});

/** Chi dung de an/hien: { active: boolean }. */
export const PATCH = handle(async (req: Request, { params }: Params<{ id: string }>) => {
  await requireAdmin();
  const { active } = z.object({ active: z.boolean() }).parse(await readJson(req));
  await setQuestionActive(ctx(), (await params).id, active);
});
