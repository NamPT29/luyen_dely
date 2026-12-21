import { createHash } from "node:crypto";
import mammoth from "mammoth";

/**
 * Doc tai lieu chuyen de dang Word:
 *   Heading 1 "Dang 1. ..."        -> chuyen de
 *   Heading 2 "6.1. Vat tha roi"   -> chuyen de con ("Dang 6.1. Vat tha roi")
 *   [anh de bai]                   -> de cua cau tiep theo
 *   "Cau 3. Loi giai (dap an ...: B)" -> so cau + dap an
 *   hoac "Loi giai (dap an ...: B)"  -> dap an, so cau theo thu tu trong chuyen de
 *   cac doan sau do                -> loi giai (bo dong ghi chu "Luu y: cau nay minh tu giai...")
 * Hoac de go chu:
 *   "Cau 3. <loi dan>" [+ hinh], "A. ..." ... "D. ..." (moi dong mot phuong an hoac chung dong)
 *   "Dap an: B"                     -> dap an
 *   "Giai: ..." va cac doan sau     -> loi giai
 * Heading 2 khac ("A. LY THUYET", "B. CAU HOI DINH TINH") khong tao chuyen de moi; phan ly thuyet bo qua.
 */

export const MAX_DOCX_BYTES = 25 * 1024 * 1024;
export const MAX_IMAGE_BYTES = 3 * 1024 * 1024;
const IMAGE_MIMES = new Set(["image/png", "image/jpeg", "image/gif", "image/webp"]);

export interface ParsedImage { mime: string; data: Buffer; sha256: string }
export interface ParsedQuestion {
  number: number;
  answer: 0 | 1 | 2 | 3;
  /** de dang chu (co the rong neu de la anh chup) */
  statement: string;
  options: [string, string, string, string];
  image: ParsedImage | null;
  explanation: string;
  /** dau van tay de nhan ra cau da nhap: theo anh (de la anh chup) hoac theo noi dung chu */
  key: string;
}
export interface ParsedTopic { title: string; questions: ParsedQuestion[] }
export interface WordWarning { topic: string; number: number | null; message: string }
export interface WordParseResult { topics: ParsedTopic[]; warnings: WordWarning[]; skippedNotes: number }

const sha = (b: Buffer | string) => createHash("sha256").update(b).digest("hex");
const norm = (s: string) => s.normalize("NFC").replace(/\s+/g, " ").trim().toLowerCase();
/** Dau van tay cau hoi dang chu (dung chung khi doi chieu voi cau da co trong ngan hang). */
export function textKey(statement: string, options: readonly string[]) {
  return "txt:" + sha([statement, ...options].map(norm).join("\n"));
}
export const imageKey = (sha256: string) => "img:" + sha256;

export class WordFileError extends Error {}

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };
function textOf(html: string): string {
  return html
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(td|th)>/gi, " | ")
    .replace(/<\/tr>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e: string) =>
      e[0] === "#" ? String.fromCodePoint(e[1]?.toLowerCase() === "x" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10)) : (ENTITIES[e.toLowerCase()] ?? m))
    .replace(/[ \t]+\n/g, "\n")
    .replace(/[ \t]{2,}/g, " ")
    .trim();
}

// Kieu 1 (de la anh chup): "Cau 3. Loi giai (dap an ...: B)" hoac "Loi giai (dap an ...: B)" ngay duoi anh
const SOLUTION_HEAD_RE = /^Câu\s*(\d+)\s*[.:)]?\s*(?:Lời giải|Hướng dẫn giải|Hướng dẫn|Giải)\b\s*(?:\((.*)\))?\s*:?\s*$/i;
const SOLUTION_RE = /^(?:Lời giải|Hướng dẫn giải|Hướng dẫn|Giải)\s*(?:\((.*)\))?\s*:?\s*$/i;
// Kieu 2 (de go chu): "Cau 3. <loi dan>", "A. ...", ..., "Dap an: B", "Giai: ..."
const TEXT_QUESTION_RE = /^Câu\s*(\d+)\s*[.:)]\s*([\s\S]*)$/i;
const ANSWER_LINE_RE = /^Đáp án\s*:?\s*([ABCD])\b/i;
const ANSWER_RE = /đáp án[^:]*:\s*([ABCD])\b/i;
const CHOOSE_RE = /(?:Chọn|→\s*Chọn)\s*(?:đáp án\s*)?([ABCD])\b/gi;
// ghi chu cua nguoi soan ve cach giai (khong phai noi dung bai): bo
const NOTE_RE = /^Lưu ý:\s*câu này (?:mình tự giải|chưa chụp)/i;
const ESSAY_RE = /tự luận|không có đáp án/i;
const LETTERS = "ABCD";

/** Tach "A. x  B. y" (mot hoac nhieu phuong an tren cung dong), theo dung thu tu A->D. */
function splitOptions(text: string, from: number): { idx: number; text: string }[] | null {
  const marks: { idx: number; at: number; len: number }[] = [];
  let pos = 0;
  for (let i = from; i < 4; i++) {
    const re = new RegExp(`(^|\\s)${LETTERS[i]}\\s*[.:)]\\s`, "g");
    re.lastIndex = pos;
    const m = re.exec(text);
    if (!m || (marks.length === 0 && m.index !== 0)) break;
    marks.push({ idx: i, at: m.index + m[1]!.length, len: m[0].length - m[1]!.length });
    pos = m.index + m[0].length;
  }
  if (marks.length === 0) return null;
  return marks.map((m, k) => ({ idx: m.idx, text: text.slice(m.at + m.len, marks[k + 1]?.at ?? text.length).trim() }));
}

export async function parseTopicDocx(buf: Buffer): Promise<WordParseResult> {
  if (buf.byteLength > MAX_DOCX_BYTES) throw new WordFileError("File quá lớn (tối đa 25MB)");
  const imgs: { mime: string; data: Buffer }[] = [];
  let html: string;
  try {
    const res = await mammoth.convertToHtml({ buffer: buf }, {
      externalFileAccess: false,
      convertImage: mammoth.images.imgElement(async (image) => {
        imgs.push({ mime: image.contentType, data: await image.readAsBuffer() });
        return { src: `img:${imgs.length - 1}` };
      }),
    });
    html = res.value;
  } catch {
    throw new WordFileError("Không đọc được file, cần định dạng .docx");
  }

  const topics: ParsedTopic[] = [];
  const warnings: WordWarning[] = [];
  let skippedNotes = 0;
  let h1: string | null = null;
  let title: string | null = null;
  let pendingImages: number[] = [];
  const seq = new Map<string, number>();
  const nextNumber = (t: string, n?: number) => {
    const v = n ?? (seq.get(t) ?? 0) + 1;
    seq.set(t, Math.max(seq.get(t) ?? 0, v));
    return v;
  };
  type Cur = {
    topic: string; number: number; answer: number | null; essay: boolean; images: number[]; lines: string[];
    text: boolean; stem: string[]; options: string[]; phase: "stem" | "options" | "solution";
  };
  let cur: Cur | null = null;
  let orphans = 0; // cau nam truoc tieu de Heading 1 dau tien

  const topicFor = (t: string) => {
    let tp = topics.find((x) => x.title === t);
    if (!tp) { tp = { title: t, questions: [] }; topics.push(tp); }
    return tp;
  };

  const flush = () => {
    if (!cur) return;
    const q: Cur = cur; cur = null;
    const warn = (message: string) => warnings.push({ topic: q.topic, number: q.number, message });
    const explanation = q.lines.join("\n").trim();
    let answer = q.answer;
    if (answer == null && !q.essay) {
      const all = [...explanation.matchAll(CHOOSE_RE)];
      if (all.length) answer = LETTERS.indexOf(all[all.length - 1]![1]!.toUpperCase());
    }
    if (q.essay) return warn("Câu tự luận (không có đáp án trắc nghiệm) – bỏ qua");
    if (answer == null || answer < 0) return warn("Không tìm thấy đáp án A/B/C/D – bỏ qua");
    const statement = q.stem.join("\n").trim();
    const options = [0, 1, 2, 3].map((i) => q.options[i]?.trim() ?? "") as ParsedQuestion["options"];
    let image: ParsedImage | null = null;
    if (q.images.length) {
      if (q.images.length > 1) warn(`Có ${q.images.length} ảnh, chỉ dùng ảnh cuối`);
      const img = imgs[q.images[q.images.length - 1]!]!;
      if (!IMAGE_MIMES.has(img.mime)) {
        if (!q.text) return warn(`Ảnh định dạng ${img.mime} chưa hỗ trợ (cần PNG/JPEG) – bỏ qua`);
        warn(`Ảnh định dạng ${img.mime} chưa hỗ trợ – nhập câu không kèm hình`);
      } else if (img.data.byteLength > MAX_IMAGE_BYTES) {
        if (!q.text) return warn("Ảnh đề quá lớn (> 3MB) – bỏ qua");
        warn("Ảnh quá lớn (> 3MB) – nhập câu không kèm hình");
      } else image = { mime: img.mime, data: img.data, sha256: sha(img.data) };
    }
    if (q.text) {
      if (!statement && !image) return warn("Câu không có lời dẫn – bỏ qua");
      if (options.some((o) => !o) && !image) return warn("Thiếu phương án A/B/C/D – bỏ qua");
    } else if (!image) return warn("Không có ảnh đề bài phía trên – bỏ qua");
    const tp = topicFor(q.topic);
    if (tp.questions.some((x) => x.number === q.number)) warn(`Trùng số câu ${q.number} trong cùng chuyên đề`);
    tp.questions.push({
      number: q.number, answer: answer as ParsedQuestion["answer"], explanation, statement, options, image,
      key: q.text ? textKey(statement, options) : imageKey(image!.sha256),
    });
  };

  const blockRe = /<(h[1-6]|p|table|ul|ol|blockquote)\b[^>]*>([\s\S]*?)<\/\1>/g;
  for (const m of html.matchAll(blockRe)) {
    const tag = m[1]!.toLowerCase();
    const inner = m[2]!;
    const imageIds = [...inner.matchAll(/<img[^>]*src="img:(\d+)"/g)].map((x) => Number(x[1]));
    const text = textOf(inner);

    if (tag === "h1" || tag === "h2" || tag === "h3") {
      flush(); pendingImages = [];
      if (tag === "h1") { h1 = text; title = text; }
      // "6.1. Vat tha roi" -> chuyen de con; cac tieu de muc khac ("A. LY THUYET", "B. CAU HOI...") giu chuyen de hien tai
      else if (h1 && /^\d+(\.\d+)+\.?\s/.test(text)) title = `Dạng ${text}`;
      else if (h1) title = h1;
      continue;
    }
    if (imageIds.length) {
      // hinh nam trong de go chu (giua loi dan va phuong an) thuoc ve cau dang doc
      if (cur?.text && cur.phase !== "solution") cur.images.push(...imageIds);
      else { flush(); pendingImages.push(...imageIds); }
      if (!text) continue;
    }
    if (tag !== "p" && !cur) continue;

    const head = tag === "p" ? text.match(SOLUTION_HEAD_RE) : null;
    const curIsText = (cur as Cur | null)?.text ?? false;
    const sol: RegExpMatchArray | null = tag === "p" && !head && pendingImages.length && !curIsText ? text.match(SOLUTION_RE) : null;
    if (head || sol) {
      flush();
      const paren: string = (head ? head[2] : sol![1]) ?? "";
      const am = paren.match(ANSWER_RE);
      const topic = title ?? "Chưa phân dạng";
      if (!title) orphans++;
      cur = {
        topic, number: nextNumber(topic, head ? Number(head[1]) : undefined),
        answer: am ? LETTERS.indexOf(am[1]!.toUpperCase()) : null,
        essay: ESSAY_RE.test(paren), images: pendingImages, lines: [],
        text: false, stem: [], options: [], phase: "solution",
      };
      pendingImages = [];
      continue;
    }
    const tq = tag === "p" ? text.match(TEXT_QUESTION_RE) : null;
    if (tq) {
      flush();
      const topic = title ?? "Chưa phân dạng";
      if (!title) orphans++;
      cur = {
        topic, number: nextNumber(topic, Number(tq[1])), answer: null, essay: false,
        images: pendingImages, lines: [], text: true, stem: tq[2]!.trim() ? [tq[2]!.trim()] : [], options: [], phase: "stem",
      };
      pendingImages = [];
      continue;
    }
    if (!cur || !text) continue;
    const c: Cur = cur;

    if (c.text && c.phase !== "solution") {
      const am = text.match(ANSWER_LINE_RE);
      if (am) { c.answer = LETTERS.indexOf(am[1]!.toUpperCase()); c.phase = "solution"; continue; }
      const opts = splitOptions(text, c.phase === "options" ? c.options.length : 0);
      if (opts) {
        for (const o of opts) c.options[o.idx] = o.text;
        c.phase = "options";
      } else if (c.phase === "options" && c.options.length) {
        c.options[c.options.length - 1] += " " + text; // phuong an dai bi xuong dong
      } else c.stem.push(text);
      continue;
    }
    if (NOTE_RE.test(text)) { skippedNotes++; continue; }
    c.lines.push(c.text && c.lines.length === 0 ? text.replace(/^(?:Lời giải|Hướng dẫn giải|Giải)\s*:\s*/i, "") : text);
  }
  flush();
  if (orphans) warnings.unshift({
    topic: "Chưa phân dạng", number: null,
    message: `${orphans} câu đầu file nằm trước tiêu đề Heading 1 đầu tiên nên xếp vào “Chưa phân dạng”. Nên thêm tiêu đề bài (vd “BÀI 2. …”) ở đầu file rồi nhập lại`,
  });
  return { topics: topics.filter((t) => t.questions.length > 0), warnings, skippedNotes };
}
