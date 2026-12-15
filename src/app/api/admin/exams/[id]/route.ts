import { z } from "zod";
import { handle, readJson } from "@/lib/http";
import { ctx, type Params } from "@/lib/server";
import { requireAdmin } from "@/lib/session";
import { setExamPublished } from "@/services/exams";

export const PATCH = handle(async (req: Request, { params }: Params<{ id: string }>) => {
  await requireAdmin();
  const { published } = z.object({ published: z.boolean() }).parse(await readJson(req));
  await setExamPublished(ctx(), (await params).id, published);
});
