import { handle, unauthorized } from "@/lib/http";
import { getCurrentUser } from "@/lib/session";

export const GET = handle(async (_req: Request) => {
  const u = await getCurrentUser();
  if (!u) throw unauthorized();
  return u;
});
