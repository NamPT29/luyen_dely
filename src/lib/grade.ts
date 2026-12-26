import { cookies } from "next/headers";
import { GRADES } from "@/db/chapters";

export const GRADE_COOKIE = "lop";
export const isGrade = (v: unknown): v is number => GRADES.includes(Number(v) as never);

/** Lop hoc sinh chon lan truoc (cookie); chua chon thi lay lop dau tien co noi dung. */
export async function preferredGrade(hasContent?: (g: number) => boolean): Promise<number> {
  const v = (await cookies()).get(GRADE_COOKIE)?.value;
  if (isGrade(v)) return Number(v);
  return GRADES.find((g) => hasContent?.(g)) ?? GRADES[0]!;
}
