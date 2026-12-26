import { handle } from "@/lib/http";
import { ctx } from "@/lib/server";
import { requireAdmin } from "@/lib/session";
import { STORAGE_LIMIT_BYTES, storageStats } from "@/services/storage";

export const dynamic = "force-dynamic";

export const GET = handle(async (_req: Request) => {
  await requireAdmin();
  return { ...(await storageStats(ctx())), limitBytes: STORAGE_LIMIT_BYTES };
});
