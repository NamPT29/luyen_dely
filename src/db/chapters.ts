/** Cac chuong Vat li 10, 11, 12 (CT GDPT 2018). Admin co the sua ten trong DB. */
export const DEFAULT_CHAPTERS = [
  { grade: 10, slug: "mo-dau", name: "Chương 1. Mở đầu" },
  { grade: 10, slug: "dong-hoc", name: "Chương 2. Động học" },
  { grade: 10, slug: "dong-luc-hoc", name: "Chương 3. Động lực học" },
  { grade: 10, slug: "nang-luong", name: "Chương 4. Công, năng lượng, công suất" },
  { grade: 10, slug: "dong-luong", name: "Chương 5. Động lượng" },
  { grade: 10, slug: "chuyen-dong-tron", name: "Chương 6. Chuyển động tròn" },
  { grade: 10, slug: "bien-dang", name: "Chương 7. Biến dạng của vật rắn" },
  { grade: 11, slug: "l11-dao-dong", name: "Chương 1. Dao động" },
  { grade: 11, slug: "l11-song", name: "Chương 2. Sóng" },
  { grade: 11, slug: "l11-dien-truong", name: "Chương 3. Điện trường" },
  { grade: 11, slug: "l11-dong-dien", name: "Chương 4. Dòng điện, mạch điện" },
  { grade: 12, slug: "l12-vat-li-nhiet", name: "Chương 1. Vật lí nhiệt" },
  { grade: 12, slug: "l12-khi-li-tuong", name: "Chương 2. Khí lí tưởng" },
  { grade: 12, slug: "l12-tu-truong", name: "Chương 3. Từ trường" },
  { grade: 12, slug: "l12-hat-nhan", name: "Chương 4. Vật lí hạt nhân và phóng xạ" },
] as const;

export const GRADES = [10, 11, 12] as const;

/** Ten chuong kem lop, dung trong o chon cua trang quan tri: "Lý 11 · Chương 1. Dao động". */
export const chapterLabel = (c: { grade: number; name: string }) => `Lý ${c.grade} · ${c.name}`;
