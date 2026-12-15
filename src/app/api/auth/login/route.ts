import { handle, readJson } from "@/lib/http";
import { ctx } from "@/lib/server";
import { createSession } from "@/lib/session";
import { verifyLogin } from "@/services/auth";

export const POST = handle(async (req: Request) => {
  const id = await verifyLogin(ctx(), await readJson(req));
  await createSession(id);
  return { ok: true };
});
