import { z } from "zod";
import type { AnswerKey, PublicContent, Response, Scoring } from "./types";

const text = z.string().trim().min(1).max(5000);
const optText = z.string().trim().max(5000);
const image = z.string().uuid().optional();
const four = z.tuple([optText, optText, optText, optText]);

/** Khong co anh thi de bai va 4 phuong an/y bat buoc phai co chu. */
const needsText = (c: { statement: string; image?: string; options?: string[]; statements?: string[] }) =>
  !!c.image || (c.statement.length > 0 && (c.options ?? c.statements ?? ["x"]).every((o) => o.length > 0));

export const contentSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("mcq"), statement: optText, image, options: four }),
  z.object({ type: z.literal("tf"), statement: optText, image, statements: four }),
  z.object({ type: z.literal("numeric"), statement: optText, image, unit: z.string().trim().max(50).optional() }),
]).refine(needsText, { message: "Thiếu đề bài hoặc phương án (chỉ được để trống khi câu có ảnh đề)" });

export const answerKeySchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("mcq"), correct: z.union([z.literal(0), z.literal(1), z.literal(2), z.literal(3)]) }),
  z.object({ type: z.literal("tf"), answers: z.tuple([z.boolean(), z.boolean(), z.boolean(), z.boolean()]) }),
  z.object({
    type: z.literal("numeric"),
    answer: z.number().finite(),
    tolerance: z.object({ kind: z.enum(["abs", "rel"]), value: z.number().finite().min(0) }),
  }),
]);

export const responseSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("mcq"), choice: z.number().int().min(0).max(3).nullable() }),
  z.object({ type: z.literal("tf"), answers: z.tuple([z.boolean().nullable(), z.boolean().nullable(), z.boolean().nullable(), z.boolean().nullable()]) }),
  z.object({ type: z.literal("numeric"), value: z.string().max(40).nullable() }),
]);

export const scoringSchema = z.object({
  points: z.object({ mcq: z.number().min(0), tf: z.number().min(0), numeric: z.number().min(0) }),
  tfRatios: z
    .tuple([z.number(), z.number(), z.number(), z.number(), z.number()])
    .refine((r) => r.every((x) => x >= 0 && x <= 1), "ti le phai trong [0,1]")
    .refine((r) => r.every((x, i) => i === 0 || x >= r[i - 1]!), "ti le phai tang dan theo so y dung"),
});

export const questionInputSchema = z
  .object({
    chapterId: z.string().uuid(),
    level: z.number().int().min(1).max(4),
    content: contentSchema,
    answerKey: answerKeySchema,
    explanation: z.string().trim().max(10000).nullable().optional(),
  })
  .refine((q) => q.content.type === q.answerKey.type, { message: "content va answerKey phai cung dang", path: ["answerKey"] });

export type QuestionInput = z.infer<typeof questionInputSchema>;

// kiem tra kieu tuong thich voi types.ts
type _C = PublicContent extends z.infer<typeof contentSchema> ? true : never;
type _K = AnswerKey extends z.infer<typeof answerKeySchema> ? true : never;
type _R = Response extends z.infer<typeof responseSchema> ? true : never;
type _S = Scoring extends z.infer<typeof scoringSchema> ? true : never;
export type _TypeChecks = [_C, _K, _R, _S];
