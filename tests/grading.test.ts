import { describe, expect, it } from "vitest";
import { gradeResponse, parseNumber, withinTolerance, maxScore } from "@/lib/grading";
import { DEFAULT_SCORING, type AnswerKey, type Scoring } from "@/lib/types";

const S = DEFAULT_SCORING;

describe("trắc nghiệm", () => {
  const key: AnswerKey = { type: "mcq", correct: 2 };
  it("đúng / sai / bỏ trống", () => {
    expect(gradeResponse(key, { type: "mcq", choice: 2 }, S)).toMatchObject({ status: "correct", earned: 0.25 });
    expect(gradeResponse(key, { type: "mcq", choice: 1 }, S)).toMatchObject({ status: "wrong", earned: 0 });
    expect(gradeResponse(key, { type: "mcq", choice: null }, S)).toMatchObject({ status: "blank", earned: 0 });
    expect(gradeResponse(key, null, S)).toMatchObject({ status: "blank" });
  });
  it("sai dạng response thì coi như bỏ trống", () => {
    expect(gradeResponse(key, { type: "numeric", value: "2" }, S).status).toBe("blank");
  });
});

describe("đúng/sai 4 ý – điểm lũy tiến", () => {
  const key: AnswerKey = { type: "tf", answers: [true, false, true, false] };
  const answer = (a: (boolean | null)[]) => gradeResponse(key, { type: "tf", answers: a as never }, S);
  it("0/1/2/3/4 ý đúng -> 0, 0.1, 0.25, 0.5, 1", () => {
    expect(answer([false, true, false, true]).earned).toBe(0); // 0 ý đúng
    expect(answer([true, true, false, true]).earned).toBe(0.1);
    expect(answer([true, false, false, true]).earned).toBe(0.25);
    expect(answer([true, false, true, true]).earned).toBe(0.5);
    expect(answer([true, false, true, false]).earned).toBe(1);
  });
  it("trạng thái", () => {
    expect(answer([true, false, true, false]).status).toBe("correct");
    expect(answer([true, false, true, true]).status).toBe("partial");
    expect(answer([false, true, false, true]).status).toBe("wrong");
    expect(answer([null, null, null, null]).status).toBe("blank");
  });
  it("ý bỏ trống tính là không đúng; trả detail từng ý", () => {
    const r = answer([true, null, true, null]);
    expect(r.detail).toEqual([true, false, true, false]);
    expect(r.earned).toBe(0.25);
  });
  it("cấu hình được: thang điểm và điểm tối đa tuỳ chỉnh", () => {
    const custom: Scoring = { points: { mcq: 0.25, tf: 2, numeric: 0.5 }, tfRatios: [0, 0.25, 0.5, 0.75, 1] };
    expect(gradeResponse(key, { type: "tf", answers: [true, true, true, true] }, custom)).toMatchObject({ earned: 1, max: 2 }); // 2 y dung
    expect(gradeResponse(key, { type: "tf", answers: [true, false, true, true] }, custom).earned).toBe(1.5);
  });
});

describe("đáp án số có dung sai", () => {
  const abs: AnswerKey = { type: "numeric", answer: 19.6, tolerance: { kind: "abs", value: 0.1 } };
  const rel: AnswerKey = { type: "numeric", answer: 100, tolerance: { kind: "rel", value: 0.05 } };
  const g = (k: AnswerKey, v: string | null) => gradeResponse(k, { type: "numeric", value: v }, S).status;
  it("dung sai tuyệt đối, kể cả biên", () => {
    expect(g(abs, "19.6")).toBe("correct");
    expect(g(abs, "19.7")).toBe("correct"); // đúng biên (sai số dấu phẩy động)
    expect(g(abs, "19.5")).toBe("correct");
    expect(g(abs, "19.71")).toBe("wrong");
  });
  it("dung sai tương đối", () => {
    expect(g(rel, "105")).toBe("correct");
    expect(g(rel, "95")).toBe("correct");
    expect(g(rel, "105.1")).toBe("wrong");
  });
  it("nhập dấu phẩy, khoảng trắng, ký hiệu khoa học", () => {
    expect(g(abs, " 19,6 ")).toBe("correct");
    expect(g({ type: "numeric", answer: 1500, tolerance: { kind: "abs", value: 0 } }, "1.5e3")).toBe("correct");
  });
  it("không phải số -> sai; rỗng -> bỏ trống", () => {
    expect(g(abs, "abc")).toBe("wrong");
    expect(g(abs, "1,2,3")).toBe("wrong");
    expect(g(abs, "Infinity")).toBe("wrong");
    expect(g(abs, "")).toBe("blank");
    expect(g(abs, null)).toBe("blank");
  });
  it("dung sai 0 vẫn nhận đáp án đúng", () => {
    expect(withinTolerance(0.3, 0.1 + 0.2, { kind: "abs", value: 0 })).toBe(true);
  });
});

it("parseNumber", () => {
  expect(parseNumber("-3,5")).toBe(-3.5);
  expect(parseNumber(".5")).toBe(0.5);
  expect(parseNumber("1 000")).toBe(1000);
  expect(parseNumber("")).toBeNull();
  expect(parseNumber("0x10")).toBeNull();
});

it("maxScore", () => {
  expect(maxScore(["mcq", "mcq", "tf", "numeric"], S)).toBe(1.75);
  // de TN 2025: 18 + 4 + 6 cau = 10 diem
  expect(maxScore([...Array(18).fill("mcq"), ...Array(4).fill("tf"), ...Array(6).fill("numeric")], S)).toBe(10);
});
