import { eq } from "drizzle-orm";
import { schema } from "@/db";
import { scoringSchema } from "@/lib/schemas";
import { DEFAULT_SCORING, type Scoring } from "@/lib/types";
import type { Ctx } from "./context";

/** Cau hinh diem mac dinh (admin chinh trong bang settings, key "scoring"). */
export async function getDefaultScoring(ctx: Ctx): Promise<Scoring> {
  const [row] = await ctx.db.select().from(schema.settings).where(eq(schema.settings.key, "scoring"));
  const parsed = row ? scoringSchema.safeParse(row.value) : null;
  return parsed?.success ? (parsed.data as Scoring) : DEFAULT_SCORING;
}

export async function setDefaultScoring(ctx: Ctx, input: unknown): Promise<Scoring> {
  const value = scoringSchema.parse(input) as Scoring;
  await ctx.db.insert(schema.settings).values({ key: "scoring", value })
    .onConflictDoUpdate({ target: schema.settings.key, set: { value } });
  return value;
}
