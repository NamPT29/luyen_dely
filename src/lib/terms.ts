/** Ki thi trong nam hoc. Thu tu = thu tu hien thi. */
export const TERMS = [
  { key: "ghk1", label: "Giữa học kì 1", short: "Giữa kì 1" },
  { key: "hk1", label: "Cuối học kì 1", short: "Cuối kì 1" },
  { key: "ghk2", label: "Giữa học kì 2", short: "Giữa kì 2" },
  { key: "hk2", label: "Cuối học kì 2", short: "Cuối kì 2" },
] as const;
export type Term = (typeof TERMS)[number]["key"];
export const TERM_KEYS = TERMS.map((t) => t.key) as [Term, ...Term[]];
export const termLabel = (t: string | null | undefined) => TERMS.find((x) => x.key === t)?.label ?? "Đề khác";

// "giua" phai xet truoc "hoc ki" (de "giua hoc ki 1" khong bi nhan la "cuoi ki 1")
const RULES: [RegExp, Term][] = [
  [/giữa\s*(?:học\s*)?kì\s*(?:1|i)\b|\bghk\s*1\b|\bgk\s*1\b/i, "ghk1"],
  [/giữa\s*(?:học\s*)?kì\s*(?:2|ii)\b|\bghk\s*2\b|\bgk\s*2\b/i, "ghk2"],
  [/(?:cuối\s*)?(?:học\s*)?kì\s*(?:1|i)\b|\bhk\s*1\b|\bck\s*1\b/i, "hk1"],
  [/(?:cuối\s*)?(?:học\s*)?kì\s*(?:2|ii)\b|\bhk\s*2\b|\bck\s*2\b/i, "hk2"],
];

/** Doan ki thi tu ten de: "De giua hoc ki 1 – So 01" -> "ghk1". */
export function detectTerm(title: string): Term | null {
  for (const [re, t] of RULES) if (re.test(title)) return t;
  return null;
}

/** Ten gon tren the de (da biet lop + ki): "Vat li 11 – De giua hoc ki 1 – So 01" -> "Đề số 01". */
export function shortExamTitle(title: string): string {
  const rest = title.replace(/^Vật lí\s*\d+\s*[–-]\s*/i, "");
  const m = rest.match(/(?:^|[–-]\s*)Số\s*(\d+)\s*$/i);
  if (m && /kì|kỳ/i.test(rest)) return `Đề số ${m[1]}`;
  return rest;
}
