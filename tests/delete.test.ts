import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { schema } from "@/db";
import { countQuestions, deleteQuestions, listQuestions } from "@/services/questions";
import { chapterOverview, commitTopicImport, listTopics } from "@/services/topics";
import { createManualExam } from "@/services/exams";
import { startPractice } from "@/services/attempts";
import { addQ, mcq, testCtx } from "./helpers";

const FIXTURE = readFileSync(path.resolve(__dirname, "fixtures/chuyen-de-mau.docx"));
const KEY = { type: "mcq", correct: 0 } as const;

describe("xoá câu hỏi", () => {
  it("câu chưa ai làm bị xoá hẳn; câu đã làm hoặc nằm trong đề được ẩn thay vì xoá", async () => {
    const t = await testCtx();
    const ch = t.chapters[0]!.id;
    const [a, b, c] = [await addQ(t.ctx, ch, mcq("a"), KEY), await addQ(t.ctx, ch, mcq("b"), KEY), await addQ(t.ctx, ch, mcq("c"), KEY)];
    await createManualExam(t.ctx, { title: "Đề", durationMinutes: 10, questionIds: [b] });
    await startPractice(t.ctx, t.studentId, { chapterId: ch, count: 50 }); // ca a, b, c deu nam trong bai luyen
    expect(await deleteQuestions(t.ctx, { ids: [a, b, c] })).toEqual({ deleted: 0, hidden: 3 });

    const d = await addQ(t.ctx, ch, mcq("d"), KEY);
    expect(await deleteQuestions(t.ctx, { ids: [d] })).toEqual({ deleted: 1, hidden: 0 });
    expect((await listQuestions(t.ctx)).map((q) => [q.content.statement, q.active]).sort()).toEqual([["a", false], ["b", false], ["c", false]]);
  });

  it("xoá theo bộ lọc chuyên đề: dọn luôn ảnh và chuyên đề trống; không cho xoá khi không lọc", async () => {
    const t = await testCtx();
    const ch = t.chapters[1]!.id;
    await addQ(t.ctx, ch, mcq("ngoài chuyên đề"), KEY);
    await commitTopicImport(t.ctx, FIXTURE, { chapterId: ch });
    const [t1, t2] = await listTopics(t.ctx, ch);
    expect(await countQuestions(t.ctx, { topicId: t1!.id })).toBe(2);

    expect(await deleteQuestions(t.ctx, { filter: { topicId: t1!.id } })).toEqual({ deleted: 2, hidden: 0 });
    expect((await listTopics(t.ctx, ch)).map((x) => x.id)).toEqual([t2!.id]);
    expect(await t.ctx.db.select().from(schema.images)).toHaveLength(1); // anh cua chuyen de con lai
    expect((await chapterOverview(t.ctx, t.studentId, ch)).topics).toHaveLength(1);

    await expect(deleteQuestions(t.ctx, { filter: {} })).rejects.toThrow(/bộ lọc/);
    expect(await countQuestions(t.ctx, { chapterId: ch })).toBe(2);
    // nhap lai sau khi xoa: cau da xoa duoc nhap lai binh thuong
    expect(await commitTopicImport(t.ctx, FIXTURE, { chapterId: ch })).toMatchObject({ inserted: 2, duplicates: 1 });
  });
});
