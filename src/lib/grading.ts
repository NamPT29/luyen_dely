import type { AnswerKey, GradeResult, Response, Scoring } from "./types";

/** Doc so tu o nhap: chap nhan dau phay thap phan ("1,5"), khoang trang, ky hieu 1e3. */
export function parseNumber(raw: string | null | undefined): number | null {
  if (raw == null) return null;
  const s = raw.trim().replace(/\s+/g, "").replace(",", ".");
  if (s === "" || !/^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?$/.test(s)) return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

export function withinTolerance(
  value: number,
  answer: number,
  tol: { kind: "abs" | "rel"; value: number },
): boolean {
  const allowed = tol.kind === "abs" ? tol.value : Math.abs(answer) * tol.value;
  // bien do nho cho sai so dau phay dong
  const eps = 1e-9 * Math.max(1, Math.abs(answer));
  return Math.abs(value - answer) <= allowed + eps;
}

const round = (n: number) => Math.round(n * 1e6) / 1e6;

export function gradeResponse(
  key: AnswerKey,
  response: Response | null | undefined,
  scoring: Scoring,
): GradeResult {
  const max = scoring.points[key.type];
  const blank: GradeResult = { status: "blank", earned: 0, max };
  if (!response || response.type !== key.type) return blank;

  switch (key.type) {
    case "mcq": {
      const r = response as Extract<Response, { type: "mcq" }>;
      if (r.choice == null) return blank;
      return r.choice === key.correct
        ? { status: "correct", earned: max, max }
        : { status: "wrong", earned: 0, max };
    }
    case "tf": {
      const r = response as Extract<Response, { type: "tf" }>;
      if (r.answers.every((a) => a == null)) return blank;
      const detail = key.answers.map((k, i) => r.answers[i] === k);
      const right = detail.filter(Boolean).length;
      const earned = round(max * (scoring.tfRatios[right] ?? 0));
      const status = right === 4 ? "correct" : right === 0 ? "wrong" : "partial";
      return { status, earned, max, detail };
    }
    case "numeric": {
      const r = response as Extract<Response, { type: "numeric" }>;
      const value = parseNumber(r.value);
      if (r.value == null || r.value.trim() === "") return blank;
      if (value == null) return { status: "wrong", earned: 0, max };
      return withinTolerance(value, key.answer, key.tolerance)
        ? { status: "correct", earned: max, max }
        : { status: "wrong", earned: 0, max };
    }
  }
}

export function maxScore(types: AnswerKey["type"][], scoring: Scoring): number {
  return round(types.reduce((s, t) => s + scoring.points[t], 0));
}
