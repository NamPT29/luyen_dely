export const QUESTION_TYPES = ["mcq", "tf", "numeric"] as const;
export type QuestionType = (typeof QUESTION_TYPES)[number];

/**
 * Phan cong khai cua cau hoi (hoc sinh duoc thay). KHONG chua dap an.
 * `image`: id anh de bai (vd de chup tu PDF). Khi co anh, cac phuong an/y co the de trong
 * vi da nam trong anh; giao dien chi hien nut A-D / a-d.
 */
export type PublicContent =
  | { type: "mcq"; statement: string; image?: string; options: [string, string, string, string] }
  | { type: "tf"; statement: string; image?: string; statements: [string, string, string, string] }
  | { type: "numeric"; statement: string; image?: string; unit?: string };

/** Dap an (chi luu server, tach rieng khoi content). */
export type AnswerKey =
  | { type: "mcq"; correct: 0 | 1 | 2 | 3 }
  | { type: "tf"; answers: [boolean, boolean, boolean, boolean] }
  | { type: "numeric"; answer: number; tolerance: { kind: "abs" | "rel"; value: number } };

/** Cau tra loi cua hoc sinh. null = bo trong. */
export type Response =
  | { type: "mcq"; choice: number | null }
  | { type: "tf"; answers: (boolean | null)[] }
  | { type: "numeric"; value: string | null };

export interface Scoring {
  /** Diem toi da cho moi dang cau. */
  points: { mcq: number; tf: number; numeric: number };
  /** Ti le diem cua cau dung/sai theo so y dung: index 0..4. */
  tfRatios: [number, number, number, number, number];
}

/** Theo de tot nghiep THPT mon Vat li tu 2025: 18 TN x 0,25 + 4 D/S x 1 + 6 tra loi ngan x 0,25 = 10 diem. */
export const DEFAULT_SCORING: Scoring = {
  points: { mcq: 0.25, tf: 1, numeric: 0.25 },
  tfRatios: [0, 0.1, 0.25, 0.5, 1],
};

export type ItemStatus = "correct" | "partial" | "wrong" | "blank";

export interface GradeResult {
  status: ItemStatus;
  earned: number;
  max: number;
  /** Chi tiet tung y (chi dang tf). */
  detail?: boolean[];
}
