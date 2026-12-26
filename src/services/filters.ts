import { sql } from "drizzle-orm";
import { schema } from "@/db";

/** Cau khong thuoc nhom "De thi" (dung cho luyen theo chuong, so cau tren trang chu). */
export const notExamQuestion = sql`(${schema.questions.topicId} is null or ${schema.questions.topicId} not in (select id from topics where kind = 'exam'))`;
