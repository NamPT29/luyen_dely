"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import type { AttemptView, ItemView } from "@/services/attempts";
import type { Response } from "@/lib/types";
import { MathText } from "./Math";

const empty = (c: ItemView["content"]): Response =>
  c.type === "mcq" ? { type: "mcq", choice: null } : c.type === "tf" ? { type: "tf", answers: [null, null, null, null] } : { type: "numeric", value: null };

export function AttemptRunner({ initial }: { initial: AttemptView }) {
  const [view, setView] = useState(initial);
  const [msg, setMsg] = useState("");
  const [left, setLeft] = useState<number | null>(null);
  const offset = useRef(new Date(initial.serverNow).getTime() - Date.now()); // lech gio client/server
  const timers = useRef(new Map<string, ReturnType<typeof setTimeout>>());
  const submitting = useRef(false);
  const done = view.status === "submitted";

  const reload = useCallback(async () => {
    const r = await fetch(`/api/attempts/${view.id}`);
    if (r.ok) setView(await r.json());
  }, [view.id]);

  const submit = useCallback(async () => {
    if (submitting.current) return;
    submitting.current = true;
    for (const t of timers.current.values()) clearTimeout(t); // cau dang cho luu se duoc gui truoc
    await Promise.all([...flushRef.current.values()].map((f) => f()));
    const r = await fetch(`/api/attempts/${view.id}/submit`, { method: "POST" });
    if (r.ok) setView(await r.json()); else setMsg((await r.json()).error ?? "Nộp bài lỗi");
    submitting.current = false;
  }, [view.id]);

  const flushRef = useRef(new Map<string, () => Promise<void>>());

  // dong ho: tu nop khi het gio
  useEffect(() => {
    if (done || !view.deadlineAt) return;
    const dl = new Date(view.deadlineAt).getTime();
    const tick = () => {
      const s = Math.max(0, Math.round((dl - (Date.now() + offset.current)) / 1000));
      setLeft(s);
      if (s === 0) submit();
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [done, view.deadlineAt, submit]);

  const setResponse = (qid: string, response: Response) => {
    setView((v) => ({ ...v, items: v.items.map((i) => (i.questionId === qid ? { ...i, response } : i)) }));
    const send = async () => {
      flushRef.current.delete(qid);
      const r = await fetch(`/api/attempts/${view.id}/items/${qid}`, { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify(response) });
      if (r.status === 409) reload(); else if (!r.ok) setMsg("Chưa lưu được, đang thử lại khi bạn đổi đáp án");
      else setMsg("");
    };
    clearTimeout(timers.current.get(qid));
    flushRef.current.set(qid, send);
    timers.current.set(qid, setTimeout(send, 400)); // tu dong luu
  };

  const check = async (qid: string) => {
    await flushRef.current.get(qid)?.();
    const r = await fetch(`/api/attempts/${view.id}/items/${qid}/check`, { method: "POST" });
    const j = await r.json();
    if (!r.ok) return setMsg(j.error);
    setView((v) => ({ ...v, items: v.items.map((i) => (i.questionId === qid ? j : i)) }));
  };

  const mm = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
  return (
    <div className="space-y-4">
      <div className="card sticky top-0 flex items-center justify-between">
        <div>
          <b>{view.examTitle ?? "Luyện theo chương"}</b>
          {done && view.score != null && <span className="ml-3">Điểm: <b>{view.score}</b> / {view.maxScore}{view.autoSubmitted && " (tự nộp do hết giờ)"}</span>}
          {msg && <span className="ml-3 text-sm text-amber-600">{msg}</span>}
        </div>
        <div className="flex items-center gap-3">
          {!done && left != null && <span className={left < 300 ? "font-mono text-red-600" : "font-mono"}>{mm(left)}</span>}
          {!done && <button className="btn" onClick={() => confirm("Nộp bài?") && submit()}>Nộp bài</button>}
        </div>
      </div>
      {view.items.map((it, n) => <Question key={it.questionId} n={n + 1} it={it} mode={view.mode} onChange={(r) => setResponse(it.questionId, r)} onCheck={() => check(it.questionId)} />)}
    </div>
  );
}

function Question({ n, it, mode, onChange, onCheck }: { n: number; it: ItemView; mode: string; onChange: (r: Response) => void; onCheck: () => void }) {
  const c = it.content;
  const r = it.response ?? empty(c);
  const dis = it.locked;
  return (
    <div className="card space-y-2">
      <div><b>Câu {n}.</b> <MathText text={c.statement} /></div>
      {c.type === "mcq" && c.options.map((o, i) => (
        <label key={i} className="flex gap-2"><input type="radio" disabled={dis} checked={r.type === "mcq" && r.choice === i} onChange={() => onChange({ type: "mcq", choice: i })} />
          <span>{"ABCD"[i]}. <MathText text={o} /></span></label>
      ))}
      {c.type === "tf" && c.statements.map((s, i) => (
        <div key={i} className="flex items-center gap-3">
          <span className="flex-1">{"abcd"[i]}) <MathText text={s} /></span>
          {[true, false].map((val) => (
            <label key={String(val)} className="flex gap-1 text-sm"><input type="radio" disabled={dis} checked={r.type === "tf" && r.answers[i] === val}
              onChange={() => { const a = [...(r as Extract<Response, { type: "tf" }>).answers] as (boolean | null)[]; a[i] = val; onChange({ type: "tf", answers: a as never }); }} />{val ? "Đúng" : "Sai"}</label>
          ))}
        </div>
      ))}
      {c.type === "numeric" && (
        <div className="flex items-center gap-2"><input className="input w-40" disabled={dis} inputMode="decimal" value={r.type === "numeric" ? (r.value ?? "") : ""} onChange={(e) => onChange({ type: "numeric", value: e.target.value })} />{c.unit && <span>{c.unit}</span>}</div>
      )}
      {mode === "practice" && !dis && <button className="btn-ghost" disabled={!it.response} onClick={onCheck}>Kiểm tra</button>}
      {it.reveal && (
        <div className="rounded bg-slate-100 p-3 text-sm">
          <p>Kết quả: <b>{it.reveal.result.status}</b> ({it.reveal.result.earned}/{it.reveal.result.max})</p>
          <p>Đáp án: <b>{formatKey(it.reveal.answerKey)}</b></p>
          {it.reveal.explanation && <div className="mt-1"><MathText text={it.reveal.explanation} /></div>}
        </div>
      )}
    </div>
  );
}

export function formatKey(k: import("@/lib/types").AnswerKey): string {
  if (k.type === "mcq") return "ABCD"[k.correct]!;
  if (k.type === "tf") return k.answers.map((a, i) => `${"abcd"[i]}-${a ? "Đ" : "S"}`).join(" ");
  return `${k.answer} (dung sai ${k.tolerance.kind === "abs" ? "±" + k.tolerance.value : "±" + k.tolerance.value * 100 + "%"})`;
}
