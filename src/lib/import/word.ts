import { createHash } from "node:crypto";
import mammoth from "mammoth";
import { PNG } from "pngjs";
import { parseShortAnswer, type ShortAnswer } from "./shortAnswer";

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
export const IMAGE_MIMES = new Set(["image/png", "image/jpeg", "image/gif", "image/webp"]);

export interface ParsedImage { mime: string; data: Buffer; sha256: string }
export interface ParsedQuestion {
  number: number;
  /** trac nghiem: chi so dap an dung (bo qua khi la cau dung/sai) */
  answer: 0 | 1 | 2 | 3;
  /** cau dung/sai 4 y: dap an tung y a-d; null = trac nghiem */
  tf: [boolean, boolean, boolean, boolean] | null;
  /** cau tra loi ngan (de la anh): dap so + sai so; null = trac nghiem / dung-sai */
  numeric: ShortAnswer | null;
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

export const sha = (b: Buffer | string) => createHash("sha256").update(b).digest("hex");
const norm = (s: string) => s.normalize("NFC").replace(/\s+/g, " ").trim().toLowerCase();
/** Dau van tay cau hoi dang chu (dung chung khi doi chieu voi cau da co trong ngan hang). */
export function textKey(statement: string, options: readonly string[]) {
  return "txt:" + sha([statement, ...options].map(norm).join("\n"));
}
export const imageKey = (sha256: string) => "img:" + sha256;

export class WordFileError extends Error {}

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };
export function textOf(html: string): string {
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
// Kieu "anh + Loi giai cau 5:  a) Đ  b) S  c) Đ  d) Đ" (hoac "Loi giai cau 12: B"); so cau tu danh lai trong chuyen de
const SOLUTION_NUM_RE = /^(?:Lời giải|Hướng dẫn giải)\s+câu\s*\d+[’']?(?:\s*\([^)]*\))?\s*:\s*(.*)$/iu;
// Kieu 2 (de go chu): "Cau 3. <loi dan>", "A. ...", ..., "Dap an: B", "Giai: ..."
const TEXT_QUESTION_RE = /^Câu\s*(\d+)\s*[.:)]\s*([\s\S]*)$/i;
const ANSWER_LINE_RE = /^Đáp án\s*:?\s*([ABCD])\b/i;
// de la anh, ngay duoi la "Dap an B. <giai thich>" (khong co dong "Loi giai")
const IMAGE_ANSWER_RE = /^Đáp án\s*:?\s*([ABCD])(?![\p{L}\d])(?!\s*[=≈≠<>≤≥])\s*[.:)]?\s*(.*)$/iu;
// ten muc chung chung -> dung ten bai/ten tai lieu lam ten chuyen de
const GENERIC_SECTION_RE = /^(?:Đề(?: bài)?(?: và (?:lời giải|đáp án))?|Lời giải|Đáp án và lời giải)$/i;
// "dap an: C" / "dap an trong PDF: d" -> phuong an; khong nhan y nho "dap an: a) T = 4 s" hay dai luong "dap an: A = 4 cm"
// ... hay ten diem "dap an: C cach A 14 cm" (chu cai roi den mot tu)
const ANSWER_RE = /đáp án[^:]*:\s*([ABCD])(?![\p{L}\d])(?!\s*[=≈≠<>≤≥)])(?!\s+\p{L})/iu;
const CHOOSE_RE = /(?:Chọn|→\s*Chọn)\s*(?:đáp án\s*)?([ABCD])\b/gi;
// ghi chu cua nguoi soan ve cach giai (khong phai noi dung bai): bo
const NOTE_RE = /^Lưu ý:\s*câu này (?:mình tự giải|chưa chụp)/i;
const ESSAY_RE = /tự luận|không có đáp án/i;
const LETTERS = "ABCD";
// Cau dung/sai: "dap an: a D; b S; c S; d D"
const TF_RE = /\b([a-d])\s*[).:]?\s*(Đúng|Sai|Đ|S)(?=$|[\s;,.)])/giu;
function parseTf(s: string): ParsedQuestion["tf"] {
  const out: (boolean | undefined)[] = [undefined, undefined, undefined, undefined];
  for (const m of s.matchAll(TF_RE)) out["abcd".indexOf(m[1]!.toLowerCase())] = /^đ/i.test(m[2]!);
  return out.every((v) => v !== undefined) ? (out as [boolean, boolean, boolean, boolean]) : null;
}

/** Ghep cac anh PNG theo chieu doc (de dai bi tach thanh 2 anh). null neu co anh khong phai PNG. */
export function stackPng(list: Buffer[]): Buffer | null {
  try {
    const pngs = list.map((b) => PNG.sync.read(b));
    const out = new PNG({ width: Math.max(...pngs.map((p) => p.width)), height: pngs.reduce((n, p) => n + p.height, 0) });
    out.data.fill(255);
    let y = 0;
    for (const p of pngs) { PNG.bitblt(p, out, 0, 0, p.width, p.height, 0, y); y += p.height; }
    return PNG.sync.write(out);
  } catch {
    return null;
  }
}

/** Ghep anh bat ky (JPEG/PNG) theo chieu doc bang sharp; dung khi stackPng khong ghep duoc. */
async function stackAny(list: { mime: string; data: Buffer }[]): Promise<{ mime: string; data: Buffer } | null> {
  try {
    const sharp = (await import("sharp")).default;
    const metas = await Promise.all(list.map((i) => sharp(i.data).metadata()));
    const width = Math.max(...metas.map((m) => m.width ?? 0));
    const height = metas.reduce((n, m) => n + (m.height ?? 0), 0);
    if (!width || !height) return null;
    let top = 0;
    const layers = list.map((i, k) => { const l = { input: i.data, top, left: 0 }; top += metas[k]!.height ?? 0; return l; });
    const data = await sharp({ create: { width, height, channels: 3, background: "#ffffff" } }).composite(layers).jpeg({ quality: 90 }).toBuffer();
    return { mime: "image/jpeg", data };
  } catch {
    return null;
  }
}

/** Tieu de tai lieu kieu "Chuong 1 – Bai 2: Cac dai luong dieu hoa" -> "Bai 2. Cac dai luong dieu hoa". */
function lessonOf(docTitle: string): string | null {
  const m = docTitle.match(/Bài\s*(\d+)\s*[:.–-]\s*(.+)$/i);
  return m ? `Bài ${m[1]}. ${m[2]!.trim()}` : null;
}
/** Tieu de tai lieu khong co "Bai N": "Chuong 4 – On tap Dong dien" -> "On tap Dong dien". */
const docNameOf = (docTitle: string) => docTitle.replace(/^Chương\s*\d+\s*[:.–-]\s*/i, "").trim() || null;
/** Bo khoang so cau o cuoi tieu de muc: "Luyen tap (Bai 1–25)" -> "Luyen tap", "Bai tap Cau 1–20" -> "Bai tap". */
const cleanSection = (t: string) =>
  t.replace(/\s*\((?:(?:Bài|Câu|Ví dụ)\s*)?\d+\s*[–-]\s*\d+[^()]*\)\s*$/i, "")
    // "(1.1–1.14)", "(Bai 9, 10, 4)", "(de danh so 1, 5, 6, 7, 7)": danh sach so cau o cuoi
    .replace(/\s*\((?:[^()\d]*\s)?\d+(?:[.,]\d+)*(?:\s*(?:[–,-]|và)\s*\d+(?:[.,]\d+)*)*\)\s*$/i, "")
    .replace(/(^|\s+)(Ví dụ)\s*\d+\s*[–-]\s*\d+\s*$/i, "$1$2").replace(/\s+(?:Câu|Bài|Ví dụ)\s*\d+\s*[–-]\s*\d+\s*$/i, "")
    .replace(/[\s,;:–-]+$/, "").trim() || t;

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
      // tieu de tai lieu (kieu "Title" cua Word) -> ten bai, dung lam tien to cho chuyen de
      styleMap: ["p[style-name='Title'] => p.doc-title:fresh"],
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
  let lesson: string | null = null;
  let docName: string | null = null; // tieu de tai lieu, khi khong co dang "Bai N"
  const withLesson = (t: string) => {
    const s = cleanSection(t);
    if (GENERIC_SECTION_RE.test(s) && (lesson ?? docName)) return (lesson ?? docName)!;
    return lesson ? `${lesson} – ${s}` : t;
  };
  // cau nam truoc tieu de muc dau tien: xep vao ten tai lieu neu co
  const currentTopic = () => {
    if (title) return title;
    if (lesson ?? docName) return (lesson ?? docName)!;
    orphans++;
    return "Chưa phân dạng";
  };
  let title: string | null = null;
  let pendingImages: number[] = [];
  const seq = new Map<string, number>();
  const nextNumber = (t: string, n?: number) => {
    const v = n ?? (seq.get(t) ?? 0) + 1;
    seq.set(t, Math.max(seq.get(t) ?? 0, v));
    return v;
  };
  type Cur = {
    topic: string; number: number; answer: number | null; tf: ParsedQuestion["tf"]; numeric?: ShortAnswer | null; flawed?: boolean; essay: boolean; images: number[]; lines: string[];
    text: boolean; stem: string[]; options: string[]; phase: "stem" | "options" | "solution";
  };
  let cur: Cur | null = null;
  let orphans = 0; // cau nam truoc tieu de Heading 1 dau tien

  const topicFor = (t: string) => {
    let tp = topics.find((x) => x.title === t);
    if (!tp) { tp = { title: t, questions: [] }; topics.push(tp); }
    return tp;
  };

  const toStack: { q: ParsedQuestion; list: { mime: string; data: Buffer }[]; topic: string; number: number; at: number }[] = [];
  const flush = () => {
    if (!cur) return;
    const q: Cur = cur; cur = null;
    const warn = (message: string) => warnings.push({ topic: q.topic, number: q.number, message });
    const explanation = q.lines.join("\n").trim();
    let answer = q.tf || q.numeric ? 0 : q.answer;
    if (answer == null && !q.essay) {
      // khong lay "Chọn X" tu ghi chu ⚠ ("⚠ … Video chọn A …"): do la y kien khac, khong phai dap an
      const all = [...q.lines.filter((l) => !l.trim().startsWith("⚠")).join("\n").matchAll(CHOOSE_RE)];
      if (all.length) answer = LETTERS.indexOf(all[all.length - 1]![1]!.toUpperCase());
    }
    if (q.flawed) return warn("Đáp án có ghi chú ⚠ (đề lỗi, đáp án tranh cãi hoặc không phương án nào đúng) – bỏ qua để không chấm oan");
    // de trac nghiem nhung khong phuong an nao dung (dap an ghi bang so): hoc sinh thay A–D ma phai go so -> bo
    if (q.numeric && /phương án/i.test(explanation)) return warn("Đề có phương án A–D nhưng đáp án là số (không phương án nào đúng) – bỏ qua");
    if (q.essay) return warn("Câu tự luận (không có đáp án trắc nghiệm) – bỏ qua");
    if (answer == null || answer < 0) return warn("Không tìm thấy đáp án A/B/C/D (hoặc đáp số trả lời ngắn) – bỏ qua");
    const statement = q.stem.join("\n").trim();
    const options = [0, 1, 2, 3].map((i) => q.options[i]?.trim() ?? "") as ParsedQuestion["options"];
    let image: ParsedImage | null = null;
    let stackLater: { mime: string; data: Buffer }[] | null = null;
    if (q.images.length) {
      let img = imgs[q.images[q.images.length - 1]!]!;
      if (q.images.length > 1) {
        // de dai bi tach thanh nhieu anh lien nhau: ghep lai thanh 1 anh
        const stacked = stackPng(q.images.map((i) => imgs[i]!.data));
        if (stacked) { img = { mime: "image/png", data: stacked }; warn(`Ghép ${q.images.length} ảnh liền nhau thành 1 – nên xem lại ảnh có bị lẹm sang câu khác không`); }
        else stackLater = q.images.map((i) => imgs[i]!); // JPEG: ghep bang sharp sau vong doc
      }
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
    const parsedQ: ParsedQuestion = {
      number: q.number, answer: answer as ParsedQuestion["answer"], tf: q.tf, numeric: q.numeric ?? null, explanation, statement, options, image,
      key: q.text ? textKey(statement, options) : imageKey(image!.sha256),
    };
    tp.questions.push(parsedQ);
    if (stackLater) toStack.push({ q: parsedQ, list: stackLater, topic: q.topic, number: q.number, at: warnings.length });
  };

  const blockRe = /<(h[1-6]|p|table|ul|ol|blockquote)\b[^>]*>([\s\S]*?)<\/\1>/g;
  for (const m of html.matchAll(blockRe)) {
    const tag = m[1]!.toLowerCase();
    const inner = m[2]!;
    const imageIds = [...inner.matchAll(/<img[^>]*src="img:(\d+)"/g)].map((x) => Number(x[1]));
    const text = textOf(inner);
    if (m[0].startsWith('<p class="doc-title"')) {
      const l = lessonOf(text);
      if (l) lesson = l; else docName ??= docNameOf(text);
      continue;
    }

    if (tag === "h1" || tag === "h2" || tag === "h3") {
      flush(); pendingImages = [];
      if (tag === "h1") { h1 = text; title = withLesson(text); }
      // "6.1. Vat tha roi" -> chuyen de con; cac tieu de muc khac ("A. LY THUYET", "B. CAU HOI...") giu chuyen de hien tai
      else if (h1 && /^\d+(\.\d+)+\.?\s/.test(text)) title = withLesson(`Dạng ${text}`);
      else if (h1) title = withLesson(h1);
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
    const curIsText: boolean = (cur as Cur | null)?.text ?? false;
    const sol: RegExpMatchArray | null = tag === "p" && !head && pendingImages.length && !curIsText ? text.match(SOLUTION_RE) : null;
    const numSol: RegExpMatchArray | null = tag === "p" && !head && !sol && pendingImages.length && !curIsText ? text.match(SOLUTION_NUM_RE) : null;
    if (head || sol || numSol) {
      flush();
      const paren: string = (head ? head[2] : sol ? sol[1] : numSol![1]) ?? "";
      const tf = parseTf(numSol ? paren : paren.replace(/^[^:]*:/, ""));
      const body: string = numSol ? paren : paren.replace(/^[^:]*:\s*/, "");
      // "A 310 K; B 353 K; C 77 K" (dien gia tri cho diem A, B, C) khong phai trac nghiem
      const labelled: boolean = /^[ABCD]\s*[=:]?\s*[−-]?\d[^;]*;\s*[ABCD]\s*[=:]?\s*[−-]?\d/.test(body);
      // ⚠ trong dap an bao dap an co van de: "A (⚠ de loi)", "D (⚠ trung voi C)", "C (⚠ video chon D)",
      // "D (⚠ dung la 5,7·10⁻⁹ Wb)", "A (B cung dung) ⚠" -> khong cham. Ghi chu kieu "D (12 lít) ⚠" (de in nham so) van giu.
      const flawed: boolean = /⚠/.test(body) && /lỗi|trùng|sai đề|không có (đáp án|phương án)|video chọn|thầy chọn|đúng là|cũng đúng|hình vẽ sai|hỏi lại/i.test(body);
      const am0: RegExpMatchArray | null = tf || labelled ? null : numSol ? paren.match(/^([ABCD])(?![\p{L}\d])(?!\s*[=≈≠<>≤≥])/u) : paren.match(ANSWER_RE);
      const am: RegExpMatchArray | null = flawed ? null : am0;
      // tra loi ngan: chi voi de la anh, dap an la 1 so (+ don vi)
      const numeric: ShortAnswer | null = !tf && !am && !flawed && !labelled && pendingImages.length && !/không có đáp án|xem lời giải|⚠/i.test(body) ? parseShortAnswer(body) : null;
      const topic = currentTopic();
      cur = {
        topic, number: nextNumber(topic, head ? Number(head[1]) : undefined),
        answer: am ? LETTERS.indexOf(am[1]!.toUpperCase()) : null, tf, numeric, flawed,
        essay: !numeric && ESSAY_RE.test(paren), images: pendingImages, lines: [],
        text: false, stem: [], options: [], phase: "solution",
      };
      pendingImages = [];
      continue;
    }
    if (tag === "p" && pendingImages.length && !curIsText && /^Đáp án\b/i.test(text)) {
      flush();
      const ia = text.match(IMAGE_ANSWER_RE); // null: "Dap an A = 2 J" -> canh bao khong co phuong an
      const rest = ia ? ia[2]!.trim() : text;
      const topic = currentTopic();
      cur = {
        topic, number: nextNumber(topic), answer: ia ? LETTERS.indexOf(ia[1]!.toUpperCase()) : null, tf: null, essay: false,
        images: pendingImages, lines: rest ? [rest] : [], text: false, stem: [], options: [], phase: "solution",
      };
      pendingImages = [];
      continue;
    }
    const tq = tag === "p" ? text.match(TEXT_QUESTION_RE) : null;
    if (tq) {
      flush();
      const topic = currentTopic();
      cur = {
        topic, number: nextNumber(topic, Number(tq[1])), answer: null, tf: null, essay: false,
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
  // ghep anh JPEG (bat dong bo); canh bao chen dung cho cua cau do
  for (const { q, list, topic, number, at } of [...toStack].reverse()) {
    const st = await stackAny(list);
    let message = `Có ${list.length} ảnh không ghép được, chỉ dùng ảnh cuối`;
    if (st && st.data.byteLength <= MAX_IMAGE_BYTES) {
      q.image = { mime: st.mime, data: st.data, sha256: sha(st.data) };
      if (!q.statement) q.key = imageKey(q.image.sha256);
      message = `Ghép ${list.length} ảnh liền nhau thành 1 – nên xem lại ảnh có bị lẹm sang câu khác không`;
    }
    warnings.splice(at, 0, { topic, number, message });
  }
  return { topics: topics.filter((t) => t.questions.length > 0), warnings, skippedNotes };
}
