import { questionInputSchema, type QuestionInput } from "../schemas";

/** Cot trong file Excel (hang 1 la tieu de). */
export const IMPORT_COLUMNS = [
  "type", "chapter", "level", "statement", "a", "b", "c", "d", "answer", "tolerance", "tolerance_type", "unit", "explanation",
] as const;
export type ImportColumn = (typeof IMPORT_COLUMNS)[number];
export type RawRow = { rowNumber: number; cells: Partial<Record<ImportColumn, string>> };

export interface RowError { row: number; field: string; message: string }
export interface ParsedRow { row: number; question: QuestionInput }
export interface ParseResult { valid: ParsedRow[]; errors: RowError[]; totalRows: number }

export interface ChapterRef { id: string; slug: string; name: string }

const TYPE_ALIASES: Record<string, "mcq" | "tf" | "numeric"> = {
  mcq: "mcq", "trắc nghiệm": "mcq", "trac nghiem": "mcq", tn: "mcq",
  tf: "tf", "đúng/sai": "tf", "đúng sai": "tf", "dung/sai": "tf", "dung sai": "tf", ds: "tf",
  numeric: "numeric", "đáp án số": "numeric", "dap an so": "numeric", "trả lời ngắn": "numeric", tln: "numeric",
};
const norm = (s: string) => s.trim().toLowerCase().replace(/\s+/g, " ");

function parseTf(raw: string): boolean[] | null {
  const chars = [...raw.replace(/[\s,;|/-]/g, "").toUpperCase()];
  if (chars.length !== 4) return null;
  const out: boolean[] = [];
  for (const c of chars) {
    if ("ĐDT1".includes(c)) out.push(true);
    else if ("SF0".includes(c)) out.push(false);
    else return null;
  }
  return out;
}

/** Doi 1 hang tho -> cau hoi hop le hoac danh sach loi theo tung truong. */
export function parseRow(raw: RawRow, chapters: ChapterRef[]): { question?: QuestionInput; errors: RowError[] } {
  const c = raw.cells;
  const errors: RowError[] = [];
  const err = (field: string, message: string) => errors.push({ row: raw.rowNumber, field, message });

  const type = TYPE_ALIASES[norm(c.type ?? "")];
  if (!type) err("type", `Dạng câu không hợp lệ: "${c.type ?? ""}" (mcq / tf / numeric)`);

  const chKey = norm(c.chapter ?? "");
  const chapter = chapters.find((x) => x.slug === chKey || norm(x.name) === chKey);
  if (!chapter) err("chapter", `Không tìm thấy chương: "${c.chapter ?? ""}"`);

  const levelNum = Number(c.level);
  if (!Number.isInteger(levelNum) || levelNum < 1 || levelNum > 4) err("level", `Mức độ phải là 1-4, nhận "${c.level ?? ""}"`);

  const statement = (c.statement ?? "").trim();
  if (!statement) err("statement", "Thiếu đề bài");

  const opts = [c.a, c.b, c.c, c.d].map((x) => (x ?? "").trim());
  if (type === "mcq" || type === "tf") {
    opts.forEach((o, i) => { if (!o) err("abcd"[i]!, type === "mcq" ? `Thiếu đáp án ${"ABCD"[i]}` : `Thiếu ý ${"abcd"[i]}`); });
  }

  const answerRaw = (c.answer ?? "").trim();
  let key: unknown;
  if (type === "mcq") {
    const idx = "ABCD".indexOf(answerRaw.toUpperCase());
    if (answerRaw.length !== 1 || idx < 0) err("answer", `Đáp án trắc nghiệm phải là A/B/C/D, nhận "${answerRaw}"`);
    else key = { type, correct: idx };
  } else if (type === "tf") {
    const tf = parseTf(answerRaw);
    if (!tf) err("answer", `Đáp án đúng/sai cần 4 ký tự Đ/S (vd: ĐSĐS), nhận "${answerRaw}"`);
    else key = { type, answers: tf };
  } else if (type === "numeric") {
    const n = Number(answerRaw.replace(",", "."));
    const tolRaw = (c.tolerance ?? "").trim();
    const tol = tolRaw === "" ? 0 : Number(tolRaw.replace(",", "."));
    const kindRaw = norm(c.tolerance_type ?? "abs");
    const kind = kindRaw === "" || ["abs", "tuyệt đối", "tuyet doi"].includes(kindRaw) ? "abs"
      : ["rel", "%", "tương đối", "tuong doi"].includes(kindRaw) ? "rel" : null;
    if (answerRaw === "" || !Number.isFinite(n)) err("answer", `Đáp án số không hợp lệ: "${answerRaw}"`);
    if (!Number.isFinite(tol) || tol < 0) err("tolerance", `Dung sai không hợp lệ: "${tolRaw}"`);
    if (!kind) err("tolerance_type", `Loại dung sai phải là abs hoặc rel, nhận "${c.tolerance_type}"`);
    if (answerRaw !== "" && Number.isFinite(n) && Number.isFinite(tol) && tol >= 0 && kind) {
      // dung sai tuong doi nhap theo %: 5 nghia la 5%
      key = { type, answer: n, tolerance: { kind, value: kind === "rel" ? tol / 100 : tol } };
    }
  }
  if (errors.length || !type || !chapter) return { errors };

  const content =
    type === "mcq" ? { type, statement, options: opts } :
    type === "tf" ? { type, statement, statements: opts } :
    { type, statement, ...((c.unit ?? "").trim() ? { unit: c.unit!.trim() } : {}) };

  const parsed = questionInputSchema.safeParse({ chapterId: chapter.id, level: levelNum, content, answerKey: key, explanation: (c.explanation ?? "").trim() || null });
  if (!parsed.success) {
    for (const i of parsed.error.issues) err(String(i.path.at(-1) ?? "row"), i.message);
    return { errors };
  }
  return { question: parsed.data, errors };
}

export function parseRows(rows: RawRow[], chapters: ChapterRef[]): ParseResult {
  const valid: ParsedRow[] = [];
  const errors: RowError[] = [];
  for (const r of rows) {
    const out = parseRow(r, chapters);
    errors.push(...out.errors);
    if (out.question) valid.push({ row: r.rowNumber, question: out.question });
  }
  return { valid, errors, totalRows: rows.length };
}
