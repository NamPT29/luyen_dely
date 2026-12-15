import type { AnswerKey, Response } from "./types";

const num = (n: number) => n.toLocaleString("vi-VN", { maximumFractionDigits: 6 });

/** Hien thi dap an (chi dung khi da duoc phep xem). */
export function formatKey(k: AnswerKey): string {
  if (k.type === "mcq") return "ABCD"[k.correct]!;
  if (k.type === "tf") return k.answers.map((a, i) => `${"abcd"[i]}) ${a ? "Đ" : "S"}`).join("  ");
  const tol = k.tolerance.value === 0 ? "" : k.tolerance.kind === "abs" ? ` (±${num(k.tolerance.value)})` : ` (±${num(k.tolerance.value * 100)}%)`;
  return `${num(k.answer)}${tol}`;
}

export function formatResponse(r: Response | null | undefined): string {
  if (!r) return "Bỏ trống";
  if (r.type === "mcq") return r.choice == null ? "Bỏ trống" : "ABCD"[r.choice]!;
  if (r.type === "tf") return r.answers.every((a) => a == null) ? "Bỏ trống" : r.answers.map((a, i) => `${"abcd"[i]}) ${a == null ? "–" : a ? "Đ" : "S"}`).join("  ");
  return r.value?.trim() ? r.value : "Bỏ trống";
}

/** Da tra loi day du? (dung/sai can du 4 y) */
export function isComplete(r: Response | null | undefined): boolean {
  if (!r) return false;
  if (r.type === "mcq") return r.choice != null;
  if (r.type === "tf") return r.answers.every((a) => a != null);
  return !!r.value?.trim();
}
export function isStarted(r: Response | null | undefined): boolean {
  if (!r) return false;
  if (r.type === "tf") return r.answers.some((a) => a != null);
  return isComplete(r);
}
