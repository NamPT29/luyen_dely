import { inArray } from "drizzle-orm";
import { schema } from "@/db";
import type { ParsedImage } from "@/lib/import/word";
import type { Ctx } from "./context";

/**
 * Ghi anh (trung sha256 thi dung lai) theo lo ~2MB va tra ve sha -> id.
 * Gop lenh ghi vi CSDL o xa may chu: moi luot goi ton thoi gian.
 */
export async function upsertImages(db: Ctx["db"], list: ParsedImage[]): Promise<Map<string, string>> {
  const imgs = [...new Map(list.map((m) => [m.sha256, m])).values()];
  const ids = new Map<string, string>();
  for (let i = 0; i < imgs.length;) {
    const batch: ParsedImage[] = [];
    for (let bytes = 0; i < imgs.length && (batch.length === 0 || bytes + imgs[i]!.data.byteLength <= 2_000_000); i++) {
      bytes += imgs[i]!.data.byteLength; batch.push(imgs[i]!);
    }
    await db.insert(schema.images).values(batch.map((m) => ({ sha256: m.sha256, mime: m.mime, data: m.data }))).onConflictDoNothing();
    const rows = await db.select({ id: schema.images.id, sha: schema.images.sha256 }).from(schema.images)
      .where(inArray(schema.images.sha256, batch.map((m) => m.sha256)));
    for (const r of rows) ids.set(r.sha, r.id);
  }
  return ids;
}
