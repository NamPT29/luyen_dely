export interface ShortAnswer { answer: number; tolerance: { kind: "abs" | "rel"; value: number }; unit: string }

/**
 * Dap an tra loi ngan: "−8 cm", "≈ 17,3 cm/s", "a = 4", "81%", "π/3 rad", "1,3π rad".
 * Sai so: nhan moi so lam tron ra dung dap an (theo so chu so thap phan cua dap an);
 * dap an viet theo π thi sai so 1%. Bieu thuc co ±, √ -> null (khong cham tu dong duoc).
 */
export function parseShortAnswer(raw: string): ShortAnswer | null {
  // "940 500 J", "42 703,96 J": bo dau cach phan nghin
  let s = raw.trim().replace(/(\d) (?=\d{3}(?!\d))/g, "$1");
  if (/[±√]/.test(s)) return null;
  // bo ten dai luong phia truoc: "x = 4", "BC ≈ 0,75 m", "ε = 2,25", "|q| ≈ …"
  s = s.replace(/^≈\s*/, "").replace(/^\|?\p{L}[\p{L}\d_']*\|?\s*[=≈]\s*/u, "").replace(/^≈\s*/, "");
  const m = s.match(/^([+\-−]?\d+(?:[.,]\d+)?)?\s*(π)?\s*(?:\/\s*(\d+))?\s*(.*)$/u);
  if (!m || (!m[1] && !m[2])) return null;
  // bo ghi chu trong ngoac co dau cach phia truoc ("10 V (xem ⚠)"), giu "J/(kg.K)"
  const unit = m[4]!.replace(/(^|\s)\(.*?\)/g, "").trim();
  if (/\d/.test(unit)) return null; // con so khac phia sau: khong ro dap an
  const num = m[1] ? Number(m[1].replace("−", "-").replace(",", ".")) : 1;
  if (m[2] || m[3]) {
    const value = (num * (m[2] ? Math.PI : 1)) / (m[3] ? Number(m[3]) : 1);
    return { answer: Number(value.toFixed(6)), tolerance: { kind: "rel", value: 0.01 }, unit };
  }
  const decimals = m[1]!.split(/[.,]/)[1]?.length ?? 0;
  return { answer: num, tolerance: { kind: "abs", value: Number((0.5 * 10 ** -decimals).toFixed(decimals + 1)) }, unit };
}
