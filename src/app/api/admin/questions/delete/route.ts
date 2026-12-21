import { handle, readJson } from "@/lib/http";
import { ctx } from "@/lib/server";
import { requireAdmin } from "@/lib/session";
import { deleteQuestions } from "@/services/questions";

/** { ids: [...] } hoac { filter: {...} }. Cau da co nguoi lam / nam trong de thi -> an thay vi xoa. */
export const POST = handle(async (req: Request) => {
  await requireAdmin();
  return deleteQuestions(ctx(), await readJson(req));
});
