export interface ShortAnswer { answer: number; tolerance: { kind: "abs" | "rel"; value: number }; unit: string }

/**
 * Dap an tra loi ngan: "−8 cm", "≈ 17,3 cm/s", "a = 4", "81%", "π/3 rad", "1,3π rad".
 * Sai so: nhan moi so lam tron ra dung dap an (theo so chu so thap phan cua dap an);
 * dap an viet theo π thi sai so 1%. Bieu thuc co ±, √, cong thuc -> null (khong cham tu dong duoc).
 * Luy thua "8.10⁻¹⁵ N" -> dap an 8, don vi "×10⁻¹⁵ N".
 */
export function parseShortAnswer(raw: string): ShortAnswer | null {
  // "940 500 J", "42 703,96 J": bo dau cach phan nghin
  let s = raw.trim().replace(/(\d) (?=\d{3}(?!\d))/g, "$1");
  if (/[±√]/.test(s)) return null;
  // bo ten dai luong phia truoc: "x = 4", "BC ≈ 0,75 m", "ε = 2,25", "|q| ≈ …"
  s = s.replace(/^≈\s*/, "").replace(/^\|?\p{L}[\p{L}\d_']*\|?\s*[=≈]\s*/u, "").replace(/^≈\s*/, "");
  // luy thua "8.10⁻¹⁵ N", "≈ 6.10⁵ J": hoc sinh go he so, phan "×10⁻¹⁵ N" hien canh o nhap nhu don vi
  const pw = s.match(/^([+\-−]?\d+(?:[.,]\d+)?)\s*[.·×x]\s*10([⁻]?[⁰¹²³⁴⁵⁶⁷⁸⁹]+)(?![⁰¹²³⁴⁵⁶⁷⁸⁹])\s*(.*)$/u);
  if (pw) {
    const rest = cleanUnit(pw[3]!);
    // ".Q": bieu thuc phia sau -> khong ro dap an
    if (rest === null || /\d\s*[⁰¹²³⁴⁵⁶⁷⁸⁹⁻]|^[.·]\s*\p{L}/u.test(rest)) return null;
    return { ...absAnswer(pw[1]!), unit: `×10${pw[2]}${rest ? ` ${rest}` : ""}` };
  }
  // con lai: "10⁵ Pa", "π(0,2.10⁻³)²", "4.10^5" -> khong cham tu dong
  if (/\d\s*[⁰¹²³⁴⁵⁶⁷⁸⁹⁻]|\d\s*\^/.test(s)) return null;
  const m = s.match(/^([+\-−]?\d+(?:[.,]\d+)?)?\s*(π)?\s*(?:\/\s*(\d+))?\s*(.*)$/u);
  if (!m || (!m[1] && !m[2])) return null;
  // so dinh lien chu (khong phai π): cong thuc "2NkT/V", "3RT0" -> khong phai dap so
  if (m[1] && !m[2] && !m[3] && /^\p{L}/u.test(m[4]!) && !/\s/.test(s.slice(m[1].length, m[1].length + 1))) return null;
  const unit = cleanUnit(m[4]!);
  if (unit === null) return null;
  const num = m[1] ? Number(m[1].replace("−", "-").replace(",", ".")) : 1;
  if (m[2] || m[3]) {
    const value = (num * (m[2] ? Math.PI : 1)) / (m[3] ? Number(m[3]) : 1);
    return { answer: Number(value.toFixed(6)), tolerance: { kind: "rel", value: 0.01 }, unit };
  }
  return { ...absAnswer(m[1]!), unit };
}

/** Bo ghi chu trong ngoac co dau cach phia truoc ("10 V (xem ⚠)"), giu "J/(kg.K)"; con so khac phia sau -> null. */
function cleanUnit(raw: string): string | null {
  const unit = raw.replace(/(^|\s)\(.*?\)/g, "").trim();
  // con so khac, hoac chu phia sau ("0,02 N, nằm ngang", "0,138 T; F đi vào", "→ A") -> khong ro dap an
  return /\d|[,;→⇒]/.test(unit) ? null : unit;
}

/** Sai so nua don vi cua chu so cuoi: "17,3" -> ±0,05. */
function absAnswer(numText: string): Omit<ShortAnswer, "unit"> {
  const decimals = numText.split(/[.,]/)[1]?.length ?? 0;
  return { answer: Number(numText.replace("−", "-").replace(",", ".")), tolerance: { kind: "abs", value: Number((0.5 * 10 ** -decimals).toFixed(decimals + 1)) } };
}
