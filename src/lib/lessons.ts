/**
 * Gom chuyen de theo bai ("Bai N."), ke ca chuyen de nhap sau (vd. bo Dung/Sai them vao cuoi).
 * Ten bai = phan dau chung dai nhat (tach theo " – ") cua cac chuyen de trong bai, nen
 * "Bai 1. Dong dien – Dien tro – X" cho bai "Bai 1. Dong dien – Dien tro", muc "X".
 * Chuyen de khong co "Bai N." lien nhau thi chung 1 nhom khong ten (lesson = null).
 */
export function groupLessons<T extends { title: string }>(topics: T[]) {
  type Item = T & { section: string };
  const out: { lesson: string | null; items: Item[] }[] = [];
  const byNo = new Map<string, { group: (typeof out)[number]; topics: T[] }>();
  for (const t of topics) {
    const no = t.title.match(/^Bài\s*(\d+)\.\s/)?.[1];
    const last = out[out.length - 1];
    if (no) {
      const g = byNo.get(no);
      if (g) g.topics.push(t);
      else { const group = { lesson: "", items: [] as Item[] }; out.push(group); byNo.set(no, { group, topics: [t] }); }
    } else if (last && last.lesson === null) last.items.push({ ...t, section: t.title });
    else out.push({ lesson: null, items: [{ ...t, section: t.title }] });
  }
  for (const { group, topics: ts } of byNo.values()) {
    const parts = ts.map((t) => t.title.split(" – "));
    const same = (n: number) => parts.every((p) => p.slice(0, n).join(" – ") === parts[0]!.slice(0, n).join(" – "));
    let n = Math.max(1, Math.min(...parts.map((p) => p.length)) - 1);
    while (n > 1 && !same(n)) n--;
    if (!same(1)) n = 0; // cung so bai nhung ten bai khac nhau
    group.lesson = n ? parts[0]!.slice(0, n).join(" – ") : ts[0]!.title.match(/^Bài\s*\d+\.[^–]*/)![0].trim();
    group.items = ts.map((t, i) => ({ ...t, section: (n && parts[i]!.slice(n).join(" – ")) || t.title }));
  }
  return out;
}
