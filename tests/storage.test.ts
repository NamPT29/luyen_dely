import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { schema } from "@/db";
import { getAttemptView, purgeStalePractice, saveAnswer, startPractice, submitAttempt } from "@/services/attempts";
import { updateQuestion } from "@/services/questions";
import { formatBytes, storageStats } from "@/services/storage";
import { addQ, mcq, testCtx } from "./helpers";

const KEY = { type: "mcq", correct: 2 } as const;

describe("lưu gọn bài làm", () => {
  it("nội dung mỗi phiên bản câu hỏi chỉ lưu 1 lần dù nhiều lượt làm; sửa câu không làm đổi bài cũ", async () => {
    const t = await testCtx();
    const ch = t.chapters[0]!.id;
    const q = await addQ(t.ctx, ch, mcq("Đề cũ"), KEY);
    const a1 = await startPractice(t.ctx, t.studentId, { chapterId: ch });
    const a2 = await startPractice(t.ctx, t.otherId, { chapterId: ch });
    expect(await t.ctx.db.select().from(schema.questionVersions)).toHaveLength(1);

    await updateQuestion(t.ctx, q, { chapterId: ch, level: 1, content: mcq("Đề mới"), answerKey: { type: "mcq", correct: 0 } });
    await saveAnswer(t.ctx, t.studentId, a1.id, q, { type: "mcq", choice: 2 });
    const done = await submitAttempt(t.ctx, t.studentId, a1.id);
    expect(done.items[0]!.content.statement).toBe("Đề cũ");
    expect(done.items[0]!.reveal!.result.status).toBe("correct"); // cham theo dap an luc bat dau

    const a3 = await startPractice(t.ctx, t.studentId, { chapterId: ch });
    expect(a3.items[0]!.content.statement).toBe("Đề mới");
    expect(await t.ctx.db.select().from(schema.questionVersions)).toHaveLength(2);
    expect((await getAttemptView(t.ctx, t.otherId, a2.id)).items[0]!.content.statement).toBe("Đề cũ");
  });

  it("lượt luyện tập bỏ dở > 7 ngày chưa trả lời câu nào thì bị dọn; lượt đã trả lời được giữ", async () => {
    const t = await testCtx();
    const ch = t.chapters[0]!.id;
    const q = await addQ(t.ctx, ch, mcq(), KEY);
    const empty = await startPractice(t.ctx, t.studentId, { chapterId: ch });
    const answered = await startPractice(t.ctx, t.studentId, { chapterId: ch });
    await saveAnswer(t.ctx, t.studentId, answered.id, q, { type: "mcq", choice: 1 });
    t.advance(6 * 86_400_000);
    expect(await purgeStalePractice(t.ctx)).toBe(0);
    t.advance(2 * 86_400_000);
    expect(await purgeStalePractice(t.ctx)).toBe(1);
    const left = (await t.ctx.db.select().from(schema.attempts)).map((a) => a.id);
    expect(left).toEqual([answered.id]);
    expect(left).not.toContain(empty.id);
  });

  it("migration 0003 chuyển bài làm kiểu cũ (chép nội dung từng dòng) sang bảng phiên bản, không mất dữ liệu", async () => {
    const pg = new PGlite();
    const run = async (f: string) => {
      for (const stmt of readFileSync(path.resolve(__dirname, "../drizzle", f), "utf8").split("--> statement-breakpoint")) {
        if (stmt.trim()) await pg.exec(stmt);
      }
    };
    for (const f of ["0000_init.sql", "0001_topics_images.sql", "0002_topic_kind.sql"]) await run(f);
    await pg.exec(`
      insert into chapters (id, slug, name, position) values ('00000000-0000-0000-0000-000000000001', 'c', 'C', 1);
      insert into users (id, email, password_hash, name) values ('00000000-0000-0000-0000-0000000000a1', 'a@x', 'x', 'A');
      insert into questions (id, chapter_id, type, level, content, answer_key, explanation, version) values
        ('00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-000000000001', 'mcq', 1,
         '{"type":"mcq","statement":"moi","options":["a","b","c","d"]}', '{"type":"mcq","correct":0}', 'lg moi', 2);
      insert into attempts (id, user_id, mode, scoring, started_at, status) values
        ('00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000a1', 'practice', '{}', now(), 'submitted'),
        ('00000000-0000-0000-0000-0000000000c2', '00000000-0000-0000-0000-0000000000a1', 'practice', '{}', now(), 'submitted'),
        ('00000000-0000-0000-0000-0000000000c3', '00000000-0000-0000-0000-0000000000a1', 'practice', '{}', now(), 'in_progress');
      insert into attempt_items (attempt_id, question_id, position, content_snapshot, key_snapshot, explanation_snapshot) values
        ('00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000b1', 0, '{"type":"mcq","statement":"cu","options":["a","b","c","d"]}', '{"type":"mcq","correct":3}', 'lg cu'),
        ('00000000-0000-0000-0000-0000000000c2', '00000000-0000-0000-0000-0000000000b1', 0, '{"type":"mcq","statement":"cu","options":["a","b","c","d"]}', '{"type":"mcq","correct":3}', 'lg cu'),
        ('00000000-0000-0000-0000-0000000000c3', '00000000-0000-0000-0000-0000000000b1', 0, '{"type":"mcq","statement":"moi","options":["a","b","c","d"]}', '{"type":"mcq","correct":0}', 'lg moi');
    `);
    await run("0003_question_versions.sql");
    const v = await pg.query<{ version: number; statement: string; correct: number; explanation: string }>(
      `select version, content->>'statement' statement, (answer_key->>'correct')::int correct, explanation from question_versions order by version`);
    expect(v.rows).toEqual([
      { version: -1, statement: "cu", correct: 3, explanation: "lg cu" },
      { version: 2, statement: "moi", correct: 0, explanation: "lg moi" },
    ]);
    const items = await pg.query<{ attempt_id: string; version: number }>(`select attempt_id, version from attempt_items order by attempt_id`);
    expect(items.rows.map((r) => r.version)).toEqual([-1, -1, 2]);
  });
});

describe("lớp 10, 11, 12", () => {
  it("chương có lớp, sắp theo lớp rồi thứ tự; tên chương không trùng giữa các lớp", async () => {
    const { listChapters } = await import("@/services/questions");
    const t = await testCtx();
    const chs = await listChapters(t.ctx);
    expect([...new Set(chs.map((c) => c.grade))]).toEqual([10, 11, 12]);
    expect(chs.filter((c) => c.grade === 11).map((c) => c.position)).toEqual([1, 2, 3, 4]);
    expect(new Set(chs.map((c) => c.name)).size).toBe(chs.length); // nhap Excel theo ten chuong khong bi nham lop
    expect(chs[1]!.name).toBe("Chương 2. Động học"); // thu tu lop 10 giu nguyen
  });
});

describe("dung lượng CSDL", () => {
  it("đọc được tổng dung lượng, từng bảng và ảnh", async () => {
    const t = await testCtx();
    await t.ctx.db.insert(schema.images).values({ sha256: "x", mime: "image/png", data: Buffer.alloc(5000, 1) });
    const s = await storageStats(t.ctx);
    expect(s.databaseBytes).toBeGreaterThan(0);
    expect(s.tables.map((x) => x.name)).toEqual(expect.arrayContaining(["questions", "images", "attempt_items"]));
    expect(s.images).toEqual({ count: 1, bytes: 5000 });
    expect(formatBytes(1536 * 1024)).toBe("1,5 MB");
  });
});
