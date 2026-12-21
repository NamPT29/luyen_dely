"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, CheckCircle2, Clock, CloudOff, LayoutGrid, Loader2, Send, X } from "lucide-react";
import type { AttemptView } from "@/services/attempts";
import type { Response } from "@/lib/types";
import { isComplete } from "@/lib/format";
import { Badge, Progress } from "../ui";
import { Palette, cellState } from "./Palette";
import { QuestionCard } from "./QuestionCard";
import { ResultSummary } from "./ResultSummary";
import { SECTION_META, buildSections } from "./sections";

type SaveState = "idle" | "saving" | "saved" | "error";
type Filter = "all" | "wrong" | "correct" | "blank";

const mmss = (s: number) => `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;

export function AttemptRunner({ initial }: { initial: AttemptView }) {
  const router = useRouter();
  const [view, setView] = useState(initial);
  const [left, setLeft] = useState<number | null>(null);
  const [save, setSave] = useState<SaveState>("idle");
  const [notice, setNotice] = useState("");
  const [confirming, setConfirming] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [sheet, setSheet] = useState(false);
  const [checking, setChecking] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>("all");
  const [retrying, setRetrying] = useState(false);
  const [flags, setFlags] = useState<Set<string>>(new Set());

  const offset = useRef(new Date(initial.serverNow).getTime() - Date.now()); // lech gio client/server
  const pending = useRef(new Map<string, { timer: ReturnType<typeof setTimeout>; send: () => Promise<void> }>());
  const submittingRef = useRef(false);
  const done = view.status === "submitted";
  const practice = view.mode === "practice";
  const sections = useMemo(() => buildSections(view.items), [view.items]);
  const flagKey = `flags:${view.id}`;

  useEffect(() => {
    try { setFlags(new Set(JSON.parse(localStorage.getItem(flagKey) ?? "[]"))); } catch { /* bo qua */ }
  }, [flagKey]);
  const toggleFlag = (id: string) => setFlags((prev) => {
    const next = new Set(prev);
    if (!next.delete(id)) next.add(id);
    localStorage.setItem(flagKey, JSON.stringify([...next]));
    return next;
  });

  const flushAll = useCallback(async () => {
    const jobs = [...pending.current.values()];
    jobs.forEach((j) => clearTimeout(j.timer));
    await Promise.all(jobs.map((j) => j.send()));
  }, []);

  const submit = useCallback(async (auto = false) => {
    if (submittingRef.current) return;
    submittingRef.current = true; setSubmitting(true); setConfirming(false); setSheet(false);
    await flushAll();
    const r = await fetch(`/api/attempts/${view.id}/submit`, { method: "POST" });
    if (r.ok) {
      setView(await r.json());
      setNotice(auto ? "Đã hết giờ, bài được nộp tự động." : "");
      window.scrollTo({ top: 0, behavior: "smooth" });
      router.refresh();
    } else setNotice((await r.json().catch(() => ({}))).error ?? "Nộp bài lỗi, hãy thử lại.");
    submittingRef.current = false; setSubmitting(false);
  }, [view.id, flushAll, router]);

  // dong ho do server quyet dinh; het gio thi tu nop
  useEffect(() => {
    if (done || !view.deadlineAt) return;
    const dl = new Date(view.deadlineAt).getTime();
    const tick = () => {
      const s = Math.max(0, Math.ceil((dl - (Date.now() + offset.current)) / 1000));
      setLeft(s);
      if (s === 0) void submit(true);
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [done, view.deadlineAt, submit]);

  // canh bao khi roi trang luc con cau chua luu
  useEffect(() => {
    const h = (e: BeforeUnloadEvent) => { if (pending.current.size > 0) e.preventDefault(); };
    window.addEventListener("beforeunload", h);
    return () => window.removeEventListener("beforeunload", h);
  }, []);

  const reload = useCallback(async () => {
    const r = await fetch(`/api/attempts/${view.id}`);
    if (r.ok) setView(await r.json());
  }, [view.id]);

  const setResponse = (qid: string, response: Response) => {
    setView((v) => ({ ...v, items: v.items.map((i) => (i.questionId === qid ? { ...i, response } : i)) }));
    const send = async (attempt = 0): Promise<void> => {
      setSave("saving");
      try {
        const r = await fetch(`/api/attempts/${view.id}/items/${qid}`, { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify(response) });
        if (r.status === 409) { pending.current.delete(qid); await reload(); return; }
        if (!r.ok) throw new Error(String(r.status));
        if (pending.current.get(qid)?.send === job) pending.current.delete(qid);
        setSave(pending.current.size ? "saving" : "saved");
      } catch {
        if (attempt < 3) { await new Promise((res) => setTimeout(res, 1500 * (attempt + 1))); return send(attempt + 1); }
        setSave("error");
      }
    };
    const job = () => send();
    const old = pending.current.get(qid);
    if (old) clearTimeout(old.timer);
    pending.current.set(qid, { send: job, timer: setTimeout(job, 500) });
  };

  const check = async (qid: string) => {
    setChecking(qid);
    const p = pending.current.get(qid);
    if (p) { clearTimeout(p.timer); await p.send(); }
    const r = await fetch(`/api/attempts/${view.id}/items/${qid}/check`, { method: "POST" });
    const j = await r.json();
    setChecking(null);
    if (!r.ok) return setNotice(j.error);
    setView((v) => ({ ...v, items: v.items.map((i) => (i.questionId === qid ? j : i)) }));
  };

  const retry = async () => {
    setRetrying(true);
    const body = view.examId ? { mode: "exam", examId: view.examId } : view.topicId ? { mode: "practice", topicId: view.topicId } : view.chapterId ? { mode: "practice", chapterId: view.chapterId } : { mode: "practice", onlyWrong: true };
    const r = await fetch("/api/attempts", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    const j = await r.json();
    if (r.ok) router.push(`/attempts/${j.id}`); else { setNotice(j.error); setRetrying(false); }
  };

  const jump = (id: string) => {
    setSheet(false);
    document.getElementById(`q-${id}`)?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const total = view.items.length;
  const answered = view.items.filter((i) => isComplete(i.response) || i.reveal).length;
  const unanswered = view.items.filter((i) => !i.reveal && cellState(i) !== "answered");
  const flaggedOpen = view.items.filter((i) => flags.has(i.questionId) && !i.reveal).length;
  const plain = !!view.topicId; // chuyen de: danh so theo tai lieu, khong chia phan
  const title = view.examTitle ?? view.topicTitle ?? (view.chapterName ? `Luyện tập · ${view.chapterName}` : "Luyện lại câu sai");
  const danger = left != null && left <= 300;

  const visible = (st: string) =>
    filter === "all" || (filter === "correct" && st === "correct") || (filter === "blank" && (st === "blank" || st === "empty" || st === "started")) || (filter === "wrong" && (st === "wrong" || st === "partial"));

  const timer = !done && left != null && (
    <div className={`flex items-center gap-2 rounded-lg px-3 py-2 font-mono text-2xl font-bold tabular-nums ${danger ? "animate-pulse bg-rose-50 text-rose-600" : "bg-slate-100 text-slate-900"}`} role="timer" aria-label="Thời gian còn lại">
      <Clock className="size-5" />{mmss(left)}
    </div>
  );

  const saveBadge = !done && (
    <span className="flex items-center gap-1.5 text-xs text-slate-500" aria-live="polite">
      {save === "saving" && <><Loader2 className="size-3.5 animate-spin" />Đang lưu…</>}
      {save === "saved" && <><CheckCircle2 className="size-3.5 text-emerald-500" />Đã lưu tự động</>}
      {save === "error" && <><CloudOff className="size-3.5 text-rose-500" /><span className="text-rose-600">Chưa lưu được, kiểm tra mạng</span></>}
      {save === "idle" && <>Bài làm được lưu tự động</>}
    </span>
  );

  const panel = (
    <div className="space-y-4">
      {timer}
      {!done && (
        <div>
          <div className="mb-1.5 flex justify-between text-sm"><span className="text-slate-500">Đã làm</span><span className="font-semibold text-slate-900">{answered}/{total}</span></div>
          <Progress value={total ? (answered / total) * 100 : 0} />
        </div>
      )}
      <Palette sections={sections} flags={flags} onJump={jump} reviewing={done} plain={plain} practice={practice} />
      {!done && (
        <>
          <button className="btn w-full py-2.5" onClick={() => setConfirming(true)} disabled={submitting}>
            <Send className="size-4" />{submitting ? "Đang nộp…" : practice ? "Kết thúc luyện tập" : "Nộp bài"}
          </button>
          <div className="flex justify-center">{saveBadge}</div>
        </>
      )}
    </div>
  );

  return (
    <div className="pb-24 lg:pb-0">
      <div className="mb-6 flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="mb-1 flex items-center gap-2">
            <Badge tone={practice ? "violet" : "brand"}>{practice ? "Luyện tập" : "Thi thử"}</Badge>
            {done && <Badge tone="green">Đã nộp</Badge>}
          </div>
          <h1 className="text-xl font-bold text-slate-900 sm:text-2xl">{title}</h1>
          <p className="mt-1 text-sm text-slate-500">{view.topicId && view.chapterName ? `${view.chapterName} · ` : ""}{total} câu{view.deadlineAt && !done ? ` · nộp trước ${new Date(view.deadlineAt).toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" })}` : ""}</p>
        </div>
      </div>

      {notice && (
        <div className="mb-4 flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800" role="status">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" /><span className="flex-1">{notice}</span>
          <button onClick={() => setNotice("")} aria-label="Đóng"><X className="size-4" /></button>
        </div>
      )}

      {done && <div className="mb-6"><ResultSummary view={view} sections={sections} onRetry={retry} retrying={retrying} /></div>}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_300px]">
        <div className="min-w-0 space-y-8">
          {done && (
            <div className="flex flex-wrap gap-2" role="tablist">
              {([["all", "Tất cả"], ["wrong", "Sai / chưa đủ"], ["correct", "Đúng"], ["blank", "Bỏ trống"]] as const).map(([k, label]) => (
                <button key={k} role="tab" aria-selected={filter === k} onClick={() => setFilter(k)}
                  className={`rounded-full px-3.5 py-1.5 text-sm font-medium transition ${filter === k ? "bg-slate-900 text-white" : "bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50"}`}>{label}</button>
              ))}
            </div>
          )}
          {sections.map((s) => {
            const shown = s.items.filter(({ item }) => visible(cellState(item)));
            if (shown.length === 0) return null;
            return (
              <section key={s.type} aria-labelledby={plain ? undefined : `sec-${s.type}`}>
                {!plain && (
                  <div className="mb-4 border-l-4 border-brand-600 pl-3">
                    <h2 id={`sec-${s.type}`} className="font-bold text-slate-900">PHẦN {SECTION_META[s.type].roman}. {SECTION_META[s.type].title}</h2>
                    <p className="text-sm text-slate-500">{SECTION_META[s.type].hint}</p>
                  </div>
                )}
                <div className="space-y-4">
                  {shown.map(({ item, number }) => (
                    <QuestionCard key={item.questionId} item={item} number={number} practice={practice} flagged={flags.has(item.questionId)}
                      checking={checking === item.questionId} onFlag={() => toggleFlag(item.questionId)}
                      onChange={(r) => setResponse(item.questionId, r)} onCheck={() => check(item.questionId)} />
                  ))}
                </div>
              </section>
            );
          })}
        </div>

        <aside className="hidden lg:block">
          <div className="card sticky top-24 p-4">{panel}</div>
        </aside>
      </div>

      {/* thanh duoi cho dien thoai */}
      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white/95 px-4 py-3 backdrop-blur lg:hidden">
        <div className="mx-auto flex max-w-6xl items-center gap-3">
          {!done && left != null && <span className={`font-mono text-lg font-bold tabular-nums ${danger ? "text-rose-600" : "text-slate-900"}`}>{mmss(left)}</span>}
          <span className="text-sm whitespace-nowrap text-slate-500">{done ? "Xem lại bài" : `${answered}/${total} câu`}</span>
          <button className="btn-secondary ml-auto px-3 whitespace-nowrap" onClick={() => setSheet(true)} aria-label="Danh sách câu hỏi"><LayoutGrid className="size-4" /><span className="hidden min-[380px]:inline">Câu hỏi</span></button>
          {!done && <button className="btn px-3 whitespace-nowrap" onClick={() => setConfirming(true)} disabled={submitting}><Send className="size-4" />Nộp</button>}
        </div>
      </div>

      {sheet && (
        <div className="fixed inset-0 z-40 flex items-end bg-slate-900/40 lg:hidden" onClick={() => setSheet(false)}>
          <div className="max-h-[80vh] w-full overflow-y-auto rounded-t-2xl bg-white p-5" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Danh sách câu hỏi">
            <div className="mb-4 flex items-center justify-between"><p className="font-semibold">Danh sách câu hỏi</p><button className="btn-ghost" onClick={() => setSheet(false)} aria-label="Đóng"><X className="size-4" /></button></div>
            {panel}
          </div>
        </div>
      )}

      {confirming && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-slate-900/50 p-4" onClick={() => setConfirming(false)}>
          <div className="card w-full max-w-md p-6" role="alertdialog" aria-modal="true" aria-labelledby="confirm-title" onClick={(e) => e.stopPropagation()}>
            <h2 id="confirm-title" className="text-lg font-bold text-slate-900">{practice ? "Kết thúc luyện tập?" : "Nộp bài?"}</h2>
            <p className="mt-2 text-sm text-slate-600">Sau khi nộp bạn sẽ không sửa được câu trả lời và sẽ thấy đáp án, lời giải.</p>
            {(unanswered.length > 0 || flaggedOpen > 0) && (
              <ul className="mt-4 space-y-1.5 rounded-lg bg-amber-50 p-3 text-sm text-amber-800">
                {unanswered.length > 0 && <li className="flex gap-2"><AlertTriangle className="mt-0.5 size-4 shrink-0" />Còn {unanswered.length} câu chưa làm hoặc chưa chọn đủ ý.</li>}
                {flaggedOpen > 0 && <li className="flex gap-2"><AlertTriangle className="mt-0.5 size-4 shrink-0" />{flaggedOpen} câu đang được đánh dấu xem lại.</li>}
              </ul>
            )}
            <div className="mt-6 flex justify-end gap-2">
              <button className="btn-secondary" onClick={() => setConfirming(false)} autoFocus>Làm tiếp</button>
              <button className="btn" onClick={() => submit(false)} disabled={submitting}>{practice ? "Kết thúc" : "Nộp bài"}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
