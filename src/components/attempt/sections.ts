import type { ItemView } from "@/services/attempts";
import type { QuestionType } from "@/lib/types";

/** Bo cuc 3 phan nhu de thi tot nghiep THPT tu 2025. */
export const SECTION_META: Record<QuestionType, { roman: string; title: string; hint: string }> = {
  mcq: { roman: "I", title: "Trắc nghiệm nhiều phương án lựa chọn", hint: "Mỗi câu hỏi chỉ chọn một phương án." },
  tf: { roman: "II", title: "Trắc nghiệm đúng sai", hint: "Trong mỗi ý a), b), c), d) ở mỗi câu, chọn Đúng hoặc Sai." },
  numeric: { roman: "III", title: "Trắc nghiệm trả lời ngắn", hint: "Điền kết quả dạng số. Có thể dùng dấu phẩy cho số thập phân." },
};
const ORDER: QuestionType[] = ["mcq", "tf", "numeric"];

export interface NumberedItem { item: ItemView; number: number }
export interface Section { type: QuestionType; items: NumberedItem[] }

/** Nhom cau theo dang, danh so lai tu 1 trong moi phan. */
export function buildSections(items: ItemView[]): Section[] {
  const sorted = [...items].sort((a, b) => a.position - b.position);
  return ORDER.map((type) => ({
    type,
    items: sorted.filter((i) => i.content.type === type).map((item, k) => ({ item, number: item.displayNumber ?? k + 1 })),
  })).filter((s) => s.items.length > 0);
}
