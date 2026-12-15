import { handle } from "@/lib/http";
import { buildTemplate } from "@/lib/import/excel";
import { requireAdmin } from "@/lib/session";

export const GET = handle(async (_req: Request) => {
  await requireAdmin();
  return new Response(new Uint8Array(await buildTemplate()), {
    headers: {
      "content-type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "content-disposition": 'attachment; filename="mau-nhap-cau-hoi.xlsx"',
    },
  });
});
