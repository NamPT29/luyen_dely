import mammoth from "mammoth";
import { IMAGE_MIMES, MAX_DOCX_BYTES, MAX_IMAGE_BYTES, WordFileError, imageKey, sha, stackPng, textOf, type ParsedImage } from "./word";

/**
 * Doc file Word nhieu de thi (cau truc de 2025):
 *   Heading 1 "DE GIUA HOC KI 1 – SO 01"  -> mot de
 *   Heading 2 "Bang dap an nhanh"           -> bang doi chieu (bang trac nghiem + dong "Dung/Sai: ..." + dong "Tra loi ngan: ...")
 *   Heading 2 "Phan I / II / III"           -> trac nghiem / dung-sai / tra loi ngan
 *   anh de + "Loi giai (dap an: X)" + cac dong loi giai -> mot cau
 */

export type ExamPart = "mcq" | "tf" | "numeric";
export const PART_LABEL: Record<ExamPart, string> = { mcq: "Phần I", tf: "Phần II", numeric: "Phần III" };

export interface ShortAnswer { answer: number; tolerance: { kind: "abs" | "rel"; value: number }; unit: string }
export type ExamAnswer =
  | { type: "mcq"; correct: 0 | 1 | 2 | 3 }
  | { type: "tf"; answers: [boolean, boolean, boolean, boolean] }
  | ({ type: "numeric" } & ShortAnswer);

export interface ParsedExamQuestion {
  part: ExamPart;
  /** so cau trong phan (1, 2, ...) */
  number: number;
  answer: ExamAnswer;
  /** dap an dang chu nhu trong file, de admin soat */
  answerText: string;
  image: ParsedImage;
  explanation: string;
  key: string;
}
export interface ParsedExam { title: string; questions: ParsedExamQuestion[] }
export interface ExamWarning { exam: string; part: ExamPart | null; number: number | null; message: string }
export interface ExamParseResult { exams: ParsedExam[]; warnings: ExamWarning[] }

const LETTERS = "ABCD";
const SOLUTION_RE = /^(?:Lời giải|Hướng dẫn giải|Giải)\s*\((?:đáp án)\s*:?\s*(.*)\)\s*:?\s*$/i;

/** "D", "D (theo huong dan)" -> 3 */
export function parseMcqAnswer(raw: string): 0 | 1 | 2 | 3 | null {
  // "A hoac B", "A/B", "A, B": cau co 2 dap an dung -> khong cham tu dong (tra null de bo cau)
  const m = raw.trim().match(/^([ABCD])(?![\p{L}\d])(?!\s*[=≈])(?!\s*(?:hoặc|hay|và|\/|,|;)\s*[ABCD](?![\p{L}\d]))/iu);
  return m ? (LETTERS.indexOf(m[1]!) as 0 | 1 | 2 | 3) : null;
}

/** "D – S – D – D" (hoac "Dung – Sai – ...") -> [true, false, true, true] */
export function parseTfAnswer(raw: string): [boolean, boolean, boolean, boolean] | null {
  // "a) Đ; b) S; c) Đ; d) Đ" -> bo nhan a) b) c) d)
  const parts = raw.trim().replace(/(^|[\s;,])[a-d]\)\s*/gi, "$1").split(/\s*[–—-]\s*|\s*[;,]\s*|\s+/).filter(Boolean);
  if (parts.length !== 4) return null;
  const v = parts.map((p) => (/^(Đ|Đúng)$/i.test(p) ? true : /^(S|Sai)$/i.test(p) ? false : null));
  return v.every((x) => x !== null) ? (v as [boolean, boolean, boolean, boolean]) : null;
}

/**
 * Dap an tra loi ngan: "−8 cm", "≈ 17,3 cm/s", "a = 4", "81%", "π/3 rad", "1,3π rad".
 * Sai so: nhan moi so lam tron ra dung dap an (theo so chu so thap phan cua dap an);
 * dap an viet theo π thi sai so 1%. Bieu thuc co ±, √ -> null (khong cham tu dong duoc).
 */
export function parseShortAnswer(raw: string): ShortAnswer | null {
  let s = raw.trim();
  if (/[±√]/.test(s)) return null;
  // bo ten dai luong phia truoc: "x = 4", "BC ≈ 0,75 m", "ε = 2,25", "|q| ≈ …"
  s = s.replace(/^≈\s*/, "").replace(/^\|?\p{L}[\p{L}\d_']*\|?\s*[=≈]\s*/u, "").replace(/^≈\s*/, "");
  const m = s.match(/^([+\-−]?\d+(?:[.,]\d+)?)?\s*(π)?\s*(?:\/\s*(\d+))?\s*(.*)$/u);
  if (!m || (!m[1] && !m[2])) return null;
  const unit = m[4]!.replace(/\(.*?\)/g, "").trim();
  if (/\d/.test(unit)) return null; // con so khac phia sau: khong ro dap an
  const num = m[1] ? Number(m[1].replace("−", "-").replace(",", ".")) : 1;
  if (m[2] || m[3]) {
    const value = (num * (m[2] ? Math.PI : 1)) / (m[3] ? Number(m[3]) : 1);
    return { answer: Number(value.toFixed(6)), tolerance: { kind: "rel", value: 0.01 }, unit };
  }
  const decimals = m[1]!.split(/[.,]/)[1]?.length ?? 0;
  return { answer: num, tolerance: { kind: "abs", value: Number((0.5 * 10 ** -decimals).toFixed(decimals + 1)) }, unit };
}

/** "DE GIUA HOC KI 1 – SO 01" -> "De giua hoc ki 1 – So 01" */
function examTitle(h1: string) {
  const t = h1.trim().toLocaleLowerCase("vi").replace(/\s+/g, " ");
  return (t.charAt(0).toLocaleUpperCase("vi") + t.slice(1)).replace(/([–-]\s*)(\p{L})/gu, (_, a, b: string) => a + b.toLocaleUpperCase("vi"));
}

const norm = (s: string) => s.replace(/[−]/g, "-").replace(/\s+/g, " ").replace(/\s*–\s*/g, " – ").trim();

export async function parseExamDocx(buf: Buffer): Promise<ExamParseResult> {
  if (buf.byteLength > MAX_DOCX_BYTES) throw new WordFileError("File quá lớn (tối đa 25MB)");
  const imgs: { mime: string; data: Buffer }[] = [];
  let html: string;
  try {
    html = (await mammoth.convertToHtml({ buffer: buf }, {
      externalFileAccess: false,
      convertImage: mammoth.images.imgElement(async (image) => {
        imgs.push({ mime: image.contentType, data: await image.readAsBuffer() });
        return { src: `img:${imgs.length - 1}` };
      }),
    })).value;
  } catch {
    throw new WordFileError("Không đọc được file, cần định dạng .docx");
  }

  const exams: ParsedExam[] = [];
  const warnings: ExamWarning[] = [];
  let exam: (ParsedExam & { quick: { mcq: Map<number, string>; tf: Map<number, string>; numeric: Map<number, string> } }) | null = null;
  let section: ExamPart | "key" | null = null;
  let pending: number[] = [];
  let cur: { part: ExamPart; number: number; raw: string; images: number[]; lines: string[] } | null = null;
  const count: Record<ExamPart, number> = { mcq: 0, tf: 0, numeric: 0 };

  const flush = () => {
    if (!cur || !exam) { cur = null; return; }
    const q = cur; cur = null;
    const warn = (message: string) => warnings.push({ exam: exam!.title, part: q.part, number: q.number, message });
    let answer: ExamAnswer | null = null;
    if (q.part === "mcq") { const c = parseMcqAnswer(q.raw); if (c != null) answer = { type: "mcq", correct: c }; }
    else if (q.part === "tf") { const a = parseTfAnswer(q.raw); if (a) answer = { type: "tf", answers: a }; }
    else { const a = parseShortAnswer(q.raw); if (a) answer = { type: "numeric", ...a }; }
    if (!answer) return warn(`Đáp án “${q.raw}” không chấm tự động được – bỏ câu này khỏi đề`);
    if (!q.images.length) return warn("Không có ảnh đề bài phía trên – bỏ qua");
    let img = imgs[q.images[q.images.length - 1]!]!;
    if (q.images.length > 1) {
      const stacked = stackPng(q.images.map((i) => imgs[i]!.data));
      if (stacked) { img = { mime: "image/png", data: stacked }; warn(`Ghép ${q.images.length} ảnh liền nhau thành 1 – nên xem lại ảnh`); }
      else warn(`Có ${q.images.length} ảnh không ghép được (không phải PNG), chỉ dùng ảnh cuối`);
    }
    if (!IMAGE_MIMES.has(img.mime)) return warn(`Ảnh định dạng ${img.mime} chưa hỗ trợ – bỏ qua`);
    if (img.data.byteLength > MAX_IMAGE_BYTES) return warn("Ảnh đề quá lớn (> 3MB) – bỏ qua");
    const quick = exam.quick[q.part].get(q.number);
    if (quick != null && norm(quick).split(" (")[0] !== norm(q.raw).split(" (")[0]) warn(`Lời giải ghi “${q.raw}” nhưng bảng đáp án nhanh ghi “${quick}” – đang dùng đáp án trong lời giải`);
    const s = sha(img.data);
    exam.questions.push({
      part: q.part, number: q.number, answer, answerText: q.raw, explanation: q.lines.join("\n").trim(),
      image: { mime: img.mime, data: img.data, sha256: s }, key: imageKey(s),
    });
  };

  const blockRe = /<(h[1-6]|p|table|ul|ol|blockquote)\b[^>]*>([\s\S]*?)<\/\1>/g;
  for (const m of html.matchAll(blockRe)) {
    const tag = m[1]!.toLowerCase();
    const inner = m[2]!;
    const imageIds = [...inner.matchAll(/<img[^>]*src="img:(\d+)"/g)].map((x) => Number(x[1]));
    const text = textOf(inner);

    if (tag === "h1") {
      flush(); pending = [];
      exam = { title: examTitle(text), questions: [], quick: { mcq: new Map(), tf: new Map(), numeric: new Map() } };
      exams.push(exam);
      section = null; count.mcq = count.tf = count.numeric = 0;
      continue;
    }
    if (tag[0] === "h") {
      flush(); pending = [];
      section = /đáp án nhanh/i.test(text) ? "key"
        : /^Phần\s+III\b/i.test(text) ? "numeric" : /^Phần\s+II\b/i.test(text) ? "tf" : /^Phần\s+I\b/i.test(text) ? "mcq" : null;
      continue;
    }
    if (!exam) continue;

    if (section === "key") {
      if (tag === "table") {
        const cells = [...inner.matchAll(/<t[dh][^>]*>([\s\S]*?)<\/t[dh]>/g)].map((c) => textOf(c[1]!));
        for (let i = 0; i + 1 < cells.length; i += 2) if (/^\d+$/.test(cells[i]!)) exam.quick.mcq.set(Number(cells[i]), cells[i + 1]!);
      } else {
        // "Trac nghiem: 1C  2B  3D …" (bang dap an viet thanh dong chu)
        if (/^Trắc nghiệm\s*:/i.test(text)) for (const c of text.matchAll(/(\d+)\s*([ABCD])(?![\p{L}\d])/gu)) exam.quick.mcq.set(Number(c[1]), c[2]!);
        const target = /^Đúng\s*\/\s*Sai/i.test(text) ? exam.quick.tf : /^Trả lời ngắn/i.test(text) ? exam.quick.numeric : null;
        if (target) for (const c of text.replace(/^[^:]*?(?=Câu)/, "").matchAll(/Câu\s*(\d+)\s*:\s*(.+?)\s*;?\s*(?=Câu\s*\d+\s*:|$)/g)) target.set(Number(c[1]), c[2]!.trim());
      }
      continue;
    }
    if (!section) continue;

    if (imageIds.length) {
      flush(); pending.push(...imageIds);
      if (!text) continue;
    }
    const sol = tag === "p" ? text.match(SOLUTION_RE) : null;
    if (sol) {
      flush();
      if (!pending.length) {
        warnings.push({ exam: exam.title, part: section, number: count[section] + 1, message: "Không có ảnh đề bài phía trên – bỏ qua" });
        count[section]++;
        continue;
      }
      cur = { part: section, number: ++count[section], raw: sol[1]!.trim(), images: pending, lines: [] };
      pending = [];
      continue;
    }
    if (cur && text) (cur as { lines: string[] }).lines.push(text);
  }
  flush();
  return { exams: exams.filter((e) => e.questions.length > 0), warnings };
}
