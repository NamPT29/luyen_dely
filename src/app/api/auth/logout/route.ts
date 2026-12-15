import { handle } from "@/lib/http";
import { destroySession } from "@/lib/session";

export const POST = handle(async (_req: Request) => {
  await destroySession();
  return { ok: true };
});
