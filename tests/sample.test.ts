import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { gradeResponse } from "@/lib/grading";
import { DEFAULT_SCORING, type AnswerKey, type Response } from "@/lib/types";
import { previewImport } from "@/services/import";
import { testCtx } from "./helpers";

const respond = (k: AnswerKey): Response =>
  k.type === "mcq" ? { type: "mcq", choice: k.correct } : k.type === "tf" ? { type: "tf", answers: k.answers } : { type: "numeric", value: String(k.answer) };

describe("file câu hỏi mẫu data/cau-hoi-mau-ly10.xlsx", () => {
  it("20 câu hợp lệ, đủ 3 dạng, đủ 7 chương; đáp án khai báo tự chấm đúng", async () => {
    const t = await testCtx();
    const res = await previewImport(t.ctx, readFileSync(path.resolve(__dirname, "../data/cau-hoi-mau-ly10.xlsx")));
    expect(res.errors).toEqual([]);
    expect(res.valid).toHaveLength(20);
    const qs = res.valid.map((v) => v.question);
    const count = (f: (q: (typeof qs)[number]) => string) => Object.fromEntries([...new Set(qs.map(f))].map((k) => [k, qs.filter((q) => f(q) === k).length]));
    expect(count((q) => q.content.type)).toEqual({ mcq: 10, tf: 5, numeric: 5 });
    expect(new Set(qs.map((q) => q.chapterId)).size).toBe(7);
    for (const q of qs) expect(gradeResponse(q.answerKey, respond(q.answerKey), DEFAULT_SCORING).status).toBe("correct");
  });
});
