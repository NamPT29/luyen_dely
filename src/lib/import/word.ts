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
 */

export const MAX_DOCX_BYTES = 25 * 1024 * 1024;
export const MAX_IMAGE_BYTES = 3 * 1024 * 1024;
const IMAGE_MIMES = new Set(["image/png", "image/jpeg", "image/gif", "image/webp"]);

export interface ParsedImage { mime: string; data: Buffer; sha256: string }
export interface ParsedQuestion { number: number; answer: 0 | 1 | 2 | 3; image: ParsedImage; explanation: string }
export interface ParsedTopic { title: string; questions: ParsedQuestion[] }
export interface WordWarning { topic: string; number: number | null; message: string }
export interface WordParseResult { topics: ParsedTopic[]; warnings: WordWarning[]; skippedNotes: number }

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

const QUESTION_RE = /^Câu\s*(\d+)\s*[.:)]?\s*(?:Lời giải|Hướng dẫn|Giải)?\s*(?:\((.*)\))?/i;
const ANSWER_RE = /đáp án[^:]*:\s*([ABCD])\b/i;
const CHOOSE_RE = /(?:Chọn|→\s*Chọn)\s*(?:đáp án\s*)?([ABCD])\b/gi;
// "Loi giai (dap an ...: C)" khong co "Cau N." -> danh so theo thu tu trong chuyen de
const SOLUTION_RE = /^(?:Lời giải|Hướng dẫn giải|Hướng dẫn|Giải)\s*(?:\((.*)\))?\s*:?\s*$/i;
// ghi chu cua nguoi soan ve cach giai (khong phai noi dung bai): bo
const NOTE_RE = /^Lưu ý:\s*câu này (?:mình tự giải|chưa chụp)/i;
const ESSAY_RE = /tự luận|không có đáp án/i;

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
  let cur: { topic: string; number: number; answer: number | null; essay: boolean; images: number[]; lines: string[] } | null = null;

  const topicFor = (t: string) => {
    let tp = topics.find((x) => x.title === t);
    if (!tp) { tp = { title: t, questions: [] }; topics.push(tp); }
    return tp;
  };

  const flush = () => {
    if (!cur) return;
    const q = cur; cur = null;
    const warn = (message: string) => warnings.push({ topic: q.topic, number: q.number, message });
    const explanation = q.lines.join("\n").trim();
    let answer = q.answer;
    if (answer == null && !q.essay) {
      const all = [...explanation.matchAll(CHOOSE_RE)];
      if (all.length) answer = "ABCD".indexOf(all[all.length - 1]![1]!.toUpperCase());
    }
    if (q.essay) return warn("Câu tự luận (không có đáp án trắc nghiệm) – bỏ qua");
    if (answer == null || answer < 0) return warn("Không tìm thấy đáp án A/B/C/D – bỏ qua");
    if (q.images.length === 0) return warn("Không có ảnh đề bài phía trên – bỏ qua");
    if (q.images.length > 1) warn(`Có ${q.images.length} ảnh phía trên, chỉ dùng ảnh cuối`);
    const img = imgs[q.images[q.images.length - 1]!]!;
    if (!IMAGE_MIMES.has(img.mime)) return warn(`Ảnh định dạng ${img.mime} chưa hỗ trợ (cần PNG/JPEG) – bỏ qua`);
    if (img.data.byteLength > MAX_IMAGE_BYTES) return warn("Ảnh đề quá lớn (> 3MB) – bỏ qua");
    const tp = topicFor(q.topic);
    if (tp.questions.some((x) => x.number === q.number)) warn(`Trùng số câu ${q.number} trong cùng chuyên đề`);
    tp.questions.push({
      number: q.number, answer: answer as 0 | 1 | 2 | 3, explanation,
      image: { mime: img.mime, data: img.data, sha256: createHash("sha256").update(img.data).digest("hex") },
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
      else if (h1) title = /^\d+(\.\d+)+\.?\s/.test(text) ? `Dạng ${text}` : `${h1} – ${text}`;
      else title = null; // tieu de truoc chuyen de dau tien (vd bang phim bam): bo qua
      continue;
    }
    if (imageIds.length) {
      flush();
      pendingImages.push(...imageIds);
      if (!text) continue;
    }
    const qm = tag === "p" ? text.match(QUESTION_RE) : null;
    const sm = tag === "p" && !qm && pendingImages.length ? text.match(SOLUTION_RE) : null;
    if ((qm && /lời giải|hướng dẫn|giải|đáp án/i.test(text.slice(0, 80))) || sm) {
      flush();
      const paren = (qm ? qm[2] : sm![1]) ?? "";
      const am = paren.match(ANSWER_RE);
      const topic = title ?? "Chưa phân dạng";
      cur = {
        topic, number: nextNumber(topic, qm ? Number(qm[1]) : undefined),
        answer: am ? "ABCD".indexOf(am[1]!.toUpperCase()) : null,
        essay: ESSAY_RE.test(paren), images: pendingImages, lines: [],
      };
      pendingImages = [];
      continue;
    }
    if (!cur || !text) continue;
    if (NOTE_RE.test(text)) { skippedNotes++; continue; }
    cur.lines.push(text);
  }
  flush();
  return { topics: topics.filter((t) => t.questions.length > 0), warnings, skippedNotes };
}
