import { handle, readJson } from "@/lib/http";
import { ctx } from "@/lib/server";
import { createSession } from "@/lib/session";
import { registerStudent } from "@/services/auth";

export const POST = handle(async (req: Request) => {
  const id = await registerStudent(ctx(), await readJson(req));
  await createSession(id);
  return { ok: true };
});
