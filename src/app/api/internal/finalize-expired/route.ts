import { timingSafeEqual } from "node:crypto";
import { forbidden, handle } from "@/lib/http";
import { ctx } from "@/lib/server";
import { finalizeExpiredAttempts, purgeStalePractice } from "@/services/attempts";

/** Cron goi: POST voi header `x-cron-secret`. Khong co CRON_SECRET thi tat. */
export const POST = handle(async (req: Request) => {
  const secret = process.env.CRON_SECRET;
  const got = req.headers.get("x-cron-secret") ?? "";
  if (!secret || got.length !== secret.length || !timingSafeEqual(Buffer.from(got), Buffer.from(secret))) throw forbidden();
  const c = ctx();
  return { finalized: await finalizeExpiredAttempts(c), purgedPractice: await purgeStalePractice(c) };
});
