import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { schema } from "@/db";
import { countQuestions, deleteQuestions, listQuestions, moveQuestions } from "@/services/questions";
import { adminTree, chapterOverview, commitTopicImport, listTopics } from "@/services/topics";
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

describe("chuyển chương & cây quản lý", () => {
  it("chuyển nguyên chuyên đề; gộp vào chuyên đề cùng tên; chuyển một phần thì tạo chuyên đề mới ở chương đích", async () => {
    const t = await testCtx();
    const [c2, c3] = [t.chapters[1]!.id, t.chapters[2]!.id];
    await commitTopicImport(t.ctx, FIXTURE, { chapterId: c2, kind: "qualitative" });
    const [d1, d2] = await listTopics(t.ctx, c2);

    // loc theo loai + thu tu Cau 1, 3 trong chuyen de
    expect((await listQuestions(t.ctx, { chapterId: c2, kind: "qualitative" })).map((q) => q.topicPosition)).toEqual([1, 3, 1]);
    expect(await countQuestions(t.ctx, { chapterId: c2, kind: "quantitative" })).toBe(0);

    // chuyen ca chuyen de Dang 1 (giu nguyen id chuyen de)
    expect(await moveQuestions(t.ctx, { filter: { topicId: d1!.id }, toChapterId: c3 })).toEqual({ moved: 2, topicsMoved: 1, topicsMerged: 0 });
    expect((await listTopics(t.ctx, c3)).map((x) => x.id)).toEqual([d1!.id]);
    expect(await countQuestions(t.ctx, { chapterId: c3, topicId: d1!.id })).toBe(2);

    // chuyen mot phan: chi 1 cau cua Dang 1 quay ve c2 -> tao chuyen de cung ten o c2
    const [first] = await listQuestions(t.ctx, { topicId: d1!.id });
    expect(await moveQuestions(t.ctx, { ids: [first!.id], toChapterId: c2 })).toMatchObject({ moved: 1, topicsMoved: 1 });
    const back = (await listTopics(t.ctx, c2)).find((x) => x.title === d1!.title)!;
    expect(back.id).not.toBe(d1!.id);

    // chuyen phan con lai ve: gop vao chuyen de cung ten, chuyen de cu trong bi xoa
    expect(await moveQuestions(t.ctx, { filter: { chapterId: c3 }, toChapterId: c2 })).toMatchObject({ moved: 1, topicsMerged: 1 });
    expect((await listTopics(t.ctx, c3))).toHaveLength(0);
    expect(await countQuestions(t.ctx, { topicId: back.id })).toBe(2);
    expect((await listTopics(t.ctx, c2)).map((x) => x.id).sort()).toEqual([back.id, d2!.id].sort());

    const tree = await adminTree(t.ctx);
    const ch2 = tree.find((x) => x.id === c2)!;
    expect(ch2.total).toBe(3);
    expect(ch2.kinds.find((k) => k.kind === "qualitative")!.topics.map((x) => x.total).sort()).toEqual([1, 2]);
    await expect(moveQuestions(t.ctx, { filter: {}, toChapterId: c3 })).rejects.toThrow(/bộ lọc/);
  });
});
