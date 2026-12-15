import { z } from "zod";
import { handle, readJson } from "@/lib/http";
import { ctx } from "@/lib/server";
import { requireUser } from "@/lib/session";
import { listAttempts, startExam, startPractice } from "@/services/attempts";

const startSchema = z.discriminatedUnion("mode", [
  z.object({ mode: z.literal("exam"), examId: z.string().uuid() }),
  z.object({ mode: z.literal("practice") }).passthrough(),
]);

export const GET = handle(async (_req: Request) => {
  const u = await requireUser();
  return listAttempts(ctx(), u.id);
});

export const POST = handle(async (req: Request) => {
  const u = await requireUser();
  const body = startSchema.parse(await readJson(req));
  return body.mode === "exam" ? startExam(ctx(), u.id, body.examId) : startPractice(ctx(), u.id, body);
});
