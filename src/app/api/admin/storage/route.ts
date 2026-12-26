import { handle } from "@/lib/http";
import { ctx } from "@/lib/server";
import { requireAdmin } from "@/lib/session";
import { STORAGE_LIMIT_BYTES, dbRoundTripMs, serverRegions, storageStats } from "@/services/storage";

export const dynamic = "force-dynamic";

export const GET = handle(async (_req: Request) => {
  await requireAdmin();
  const c = ctx();
  return { ...(await storageStats(c)), limitBytes: STORAGE_LIMIT_BYTES, regions: serverRegions(), roundTripMs: await dbRoundTripMs(c) };
});
