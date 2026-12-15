import { handle, readJson } from "@/lib/http";
import { ctx } from "@/lib/server";
import { requireAdmin } from "@/lib/session";
import { createManualExam, createMatrixExam, listExams } from "@/services/exams";

export const GET = handle(async (_req: Request) => {
  await requireAdmin();
  return listExams(ctx(), { publishedOnly: false });
});

/** Co `matrix` -> tao theo ma tran; nguoc lai can `questionIds`. */
export const POST = handle(async (req: Request) => {
  const admin = await requireAdmin();
  const body = (await readJson(req)) as Record<string, unknown>;
  const id = body && "matrix" in body ? await createMatrixExam(ctx(), body, admin.id) : await createManualExam(ctx(), body, admin.id);
  return { id };
});
