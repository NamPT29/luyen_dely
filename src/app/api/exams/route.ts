import { handle } from "@/lib/http";
import { ctx } from "@/lib/server";
import { requireUser } from "@/lib/session";
import { listExams } from "@/services/exams";

export const GET = handle(async (_req: Request) => {
  await requireUser();
  return listExams(ctx(), { publishedOnly: true });
});
