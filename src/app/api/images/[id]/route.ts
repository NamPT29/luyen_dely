import { handle } from "@/lib/http";
import { ctx, type Params } from "@/lib/server";
import { requireUser } from "@/lib/session";
import { getImage } from "@/services/topics";

/** Anh de bai. Id la UUID ngau nhien, anh khong doi sau khi luu nen cache lau. */
export const GET = handle(async (_req: Request, { params }: Params<{ id: string }>) => {
  await requireUser();
  const img = await getImage(ctx(), (await params).id);
  return new Response(new Uint8Array(img.data), {
    headers: {
      "content-type": img.mime,
      "cache-control": "private, max-age=31536000, immutable",
      "x-content-type-options": "nosniff",
    },
  });
});
