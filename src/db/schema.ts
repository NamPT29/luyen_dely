import { sql } from "drizzle-orm";
import {
  boolean, check, customType, foreignKey, index, integer, jsonb, pgTable, primaryKey, real, smallint, text, timestamp, uniqueIndex, uuid,
} from "drizzle-orm/pg-core";
import type { AnswerKey, GradeResult, PublicContent, Response, Scoring } from "@/lib/types";

export const users = pgTable("users", {
  id: uuid("id").primaryKey().defaultRandom(),
  email: text("email").notNull(),
  passwordHash: text("password_hash").notNull(),
  name: text("name").notNull(),
  role: text("role", { enum: ["student", "admin"] }).notNull().default("student"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [uniqueIndex("users_email_uq").on(sql`lower(${t.email})`)]);

export const chapters = pgTable("chapters", {
  id: uuid("id").primaryKey().defaultRandom(),
  slug: text("slug").notNull().unique(),
  name: text("name").notNull(),
  /** Lop 10 / 11 / 12; position la thu tu chuong trong lop. */
  grade: smallint("grade").notNull().default(10),
  position: integer("position").notNull(),
});

const bytea = customType<{ data: Buffer; driverData: Buffer }>({ dataType: () => "bytea" });

/** Chuyen de (dang bai) trong mot chuong, vd "Dang 1. Bai toan lien quan den chuyen dong co". */
export const topics = pgTable("topics", {
  id: uuid("id").primaryKey().defaultRandom(),
  chapterId: uuid("chapter_id").notNull().references(() => chapters.id),
  /** Cau hoi dinh tinh (giai thich, nhan biet) hay dinh luong (tinh toan). */
  kind: text("kind", { enum: ["qualitative", "quantitative", "exam"] }).notNull().default("quantitative"),
  title: text("title").notNull(),
  position: integer("position").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [uniqueIndex("topics_chapter_kind_title_uq").on(t.chapterId, t.kind, t.title)]);

/** Anh trong de bai. Luu trong DB de khong phu thuoc thu muc tren may chu. */
export const images = pgTable("images", {
  id: uuid("id").primaryKey().defaultRandom(),
  sha256: text("sha256").notNull().unique(),
  mime: text("mime").notNull(),
  data: bytea("data").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const questions = pgTable("questions", {
  id: uuid("id").primaryKey().defaultRandom(),
  chapterId: uuid("chapter_id").notNull().references(() => chapters.id),
  /** Thuoc chuyen de nao (neu co) va la "Cau may" trong chuyen de do. */
  topicId: uuid("topic_id").references(() => topics.id),
  topicPosition: integer("topic_position"),
  type: text("type", { enum: ["mcq", "tf", "numeric"] }).notNull(),
  level: smallint("level").notNull(),
  /** Phan hoc sinh duoc thay. */
  content: jsonb("content").$type<PublicContent>().notNull(),
  /** Dap an: CHI doc trong service cham diem / admin. */
  answerKey: jsonb("answer_key").$type<AnswerKey>().notNull(),
  explanation: text("explanation"),
  active: boolean("active").notNull().default(true),
  version: integer("version").notNull().default(1),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  check("questions_level_chk", sql`${t.level} between 1 and 4`),
  index("questions_pick_idx").on(t.chapterId, t.level, t.active),
  index("questions_topic_idx").on(t.topicId, t.topicPosition),
]);

export const settings = pgTable("settings", {
  key: text("key").primaryKey(),
  value: jsonb("value").notNull(),
});

export const exams = pgTable("exams", {
  id: uuid("id").primaryKey().defaultRandom(),
  title: text("title").notNull(),
  durationMinutes: integer("duration_minutes").notNull(),
  /** Lop (10/11/12) va ki thi, de xep vao muc Luyen de. null = chua phan loai. */
  grade: smallint("grade"),
  term: text("term", { enum: ["ghk1", "hk1", "ghk2", "hk2"] }),
  /** null = dung cau hinh mac dinh trong settings ("scoring"). */
  scoring: jsonb("scoring").$type<Scoring>(),
  published: boolean("published").notNull().default(false),
  createdBy: uuid("created_by").references(() => users.id),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [check("exams_duration_chk", sql`${t.durationMinutes} > 0`)]);

export const examQuestions = pgTable("exam_questions", {
  examId: uuid("exam_id").notNull().references(() => exams.id, { onDelete: "cascade" }),
  questionId: uuid("question_id").notNull().references(() => questions.id),
  position: integer("position").notNull(),
}, (t) => [primaryKey({ columns: [t.examId, t.questionId] })]);

export const attempts = pgTable("attempts", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id").notNull().references(() => users.id),
  mode: text("mode", { enum: ["practice", "exam"] }).notNull(),
  examId: uuid("exam_id").references(() => exams.id),
  chapterId: uuid("chapter_id").references(() => chapters.id),
  topicId: uuid("topic_id").references(() => topics.id),
  status: text("status", { enum: ["in_progress", "submitted"] }).notNull().default("in_progress"),
  /** Cau hinh diem chot tai thoi diem bat dau, doi settings sau do khong anh huong. */
  scoring: jsonb("scoring").$type<Scoring>().notNull(),
  startedAt: timestamp("started_at", { withTimezone: true }).notNull(),
  /** Chi co voi de thi; server la nguon su that cua dong ho. */
  deadlineAt: timestamp("deadline_at", { withTimezone: true }),
  submittedAt: timestamp("submitted_at", { withTimezone: true }),
  autoSubmitted: boolean("auto_submitted").notNull().default(false),
  score: real("score"),
  maxScore: real("max_score"),
}, (t) => [
  index("attempts_user_idx").on(t.userId, t.startedAt),
  // moi nguoi chi co 1 bai dang lam cho moi de thi
  uniqueIndex("attempts_one_open_exam_uq").on(t.userId, t.examId).where(sql`${t.status} = 'in_progress' and ${t.mode} = 'exam'`),
]);

/**
 * Moi phien ban cua cau hoi luu DUNG MOT LAN (de + dap an + loi giai).
 * Bai lam tro toi (question_id, version): sua cau hoi sau do khong lam lech bai da/dang lam,
 * ma khong phai chep lai noi dung vao tung dong bai lam.
 */
export const questionVersions = pgTable("question_versions", {
  questionId: uuid("question_id").notNull().references(() => questions.id, { onDelete: "cascade" }),
  version: integer("version").notNull(),
  content: jsonb("content").$type<PublicContent>().notNull(),
  answerKey: jsonb("answer_key").$type<AnswerKey>().notNull(),
  explanation: text("explanation"),
}, (t) => [primaryKey({ columns: [t.questionId, t.version] })]);

export const attemptItems = pgTable("attempt_items", {
  attemptId: uuid("attempt_id").notNull().references(() => attempts.id, { onDelete: "cascade" }),
  questionId: uuid("question_id").notNull().references(() => questions.id),
  position: integer("position").notNull(),
  /** Phien ban cau hoi luc bat dau lam (xem question_versions). */
  version: integer("version").notNull(),
  response: jsonb("response").$type<Response>(),
  answeredAt: timestamp("answered_at", { withTimezone: true }),
  /** Luyen tap: da bam "kiem tra" cho cau nay -> khoa cau tra loi va duoc xem dap an. */
  checkedAt: timestamp("checked_at", { withTimezone: true }),
  result: jsonb("result").$type<GradeResult>(),
}, (t) => [
  primaryKey({ columns: [t.attemptId, t.questionId] }),
  index("attempt_items_question_idx").on(t.questionId),
  foreignKey({ columns: [t.questionId, t.version], foreignColumns: [questionVersions.questionId, questionVersions.version] }).onDelete("restrict"),
]);
