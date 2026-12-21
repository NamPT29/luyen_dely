"use client";
import { Bookmark, Check, CheckCircle2, Lightbulb, X } from "lucide-react";
import type { ItemView } from "@/services/attempts";
import type { Response } from "@/lib/types";
import { formatKey } from "@/lib/format";
import { MathText } from "../Math";
import { QuestionImage } from "../QuestionImage";
import { Badge, STATUS_LABEL, STATUS_TONE, fmt } from "../ui";

type TfAnswers = Extract<Response, { type: "tf" }>["answers"];

const empty = (c: ItemView["content"]): Response =>
  c.type === "mcq" ? { type: "mcq", choice: null } : c.type === "tf" ? { type: "tf", answers: [null, null, null, null] } : { type: "numeric", value: null };

export function QuestionCard({ item, number, practice, flagged, onFlag, onChange, onCheck, checking }: {
  item: ItemView; number: number; practice: boolean; flagged: boolean; checking: boolean;
  onFlag: () => void; onChange: (r: Response) => void; onCheck: () => void;
}) {
  const c = item.content;
  const r = item.response ?? empty(c);
  const rev = item.reveal;
  const key = rev?.answerKey;
  const dis = item.locked;

  return (
    <article id={`q-${item.questionId}`} className={`card scroll-mt-32 p-5 sm:p-6 md:scroll-mt-24 ${flagged && !rev ? "ring-2 ring-amber-300" : ""}`}>
      <header className="mb-3 flex items-start justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-md bg-slate-900 px-2 py-0.5 text-sm font-semibold text-white">Câu {number}</span>
          {rev && <Badge tone={STATUS_TONE[rev.result.status]}>{STATUS_LABEL[rev.result.status]} · {fmt(rev.result.earned)}/{fmt(rev.result.max)} điểm</Badge>}
        </div>
        {!rev && (
          <button onClick={onFlag} aria-pressed={flagged} title="Đánh dấu để xem lại"
            className={`btn-ghost btn-sm ${flagged ? "bg-amber-50 text-amber-700 hover:bg-amber-100" : ""}`}>
            <Bookmark className={`size-4 ${flagged ? "fill-amber-400 text-amber-500" : ""}`} /><span className="hidden sm:inline">{flagged ? "Đã đánh dấu" : "Đánh dấu"}</span>
          </button>
        )}
      </header>

      {c.statement && <div className="leading-relaxed text-slate-900"><MathText text={c.statement} /></div>}
      {c.image && <QuestionImage id={c.image} className={c.statement ? "mt-3" : ""} />}

      {c.type === "mcq" && (
        // phuong an nam trong anh: chi hien 4 nut A-D gon
        <div className={`mt-4 grid gap-2 ${c.options.every((o) => !o) ? "grid-cols-4 sm:max-w-md" : "sm:grid-cols-2"}`}>
          {c.options.map((o, i) => {
            const chosen = r.type === "mcq" && r.choice === i;
            const isKey = key?.type === "mcq" && key.correct === i;
            const tone = rev
              ? isKey ? "border-emerald-500 bg-emerald-50" : chosen ? "border-rose-400 bg-rose-50" : "border-slate-200 opacity-70"
              : chosen ? "border-brand-500 bg-brand-50 ring-1 ring-brand-500" : "border-slate-200 hover:border-slate-300 hover:bg-slate-50";
            const dot = rev
              ? isKey ? "bg-emerald-500 text-white border-emerald-500" : chosen ? "bg-rose-500 text-white border-rose-500" : "border-slate-300 text-slate-500"
              : chosen ? "bg-brand-600 text-white border-brand-600" : "border-slate-300 text-slate-600";
            return (
              <button key={i} type="button" disabled={dis} onClick={() => onChange({ type: "mcq", choice: i })} aria-pressed={chosen}
                className={`flex items-start gap-3 rounded-lg border px-3 py-2.5 text-left transition disabled:cursor-default ${tone}`}>
                <span className={`grid size-7 shrink-0 place-items-center rounded-full border text-sm font-semibold ${dot}`}>{"ABCD"[i]}</span>
                {o && <span className="pt-0.5"><MathText text={o} /></span>}
                {rev && isKey && <Check className="ml-auto size-5 shrink-0 text-emerald-600" />}
                {rev && chosen && !isKey && <X className="ml-auto size-5 shrink-0 text-rose-600" />}
              </button>
            );
          })}
        </div>
      )}

      {c.type === "tf" && (
        <div className="mt-4 overflow-hidden rounded-lg border border-slate-200">
          {c.statements.map((s, i) => {
            const mine = r.type === "tf" ? r.answers[i] : null;
            const k = key?.type === "tf" ? key.answers[i] : undefined;
            const right = rev ? mine === k : undefined;
            return (
              <div key={i} className={`flex flex-col gap-2 border-b border-slate-200 px-4 py-3 last:border-b-0 sm:flex-row sm:items-center ${rev ? (right ? "bg-emerald-50/60" : "bg-rose-50/60") : ""}`}>
                <div className="flex-1"><span className="mr-1 font-semibold">{"abcd"[i]})</span>{s && <MathText text={s} />}</div>
                <div className="flex shrink-0 items-center gap-2">
                  {[true, false].map((val) => {
                    const on = mine === val;
                    const isKey = rev && k === val;
                    return (
                      <button key={String(val)} type="button" disabled={dis} aria-pressed={on}
                        onClick={() => { const a = [...(r as { answers: TfAnswers }).answers] as TfAnswers; a[i] = val; onChange({ type: "tf", answers: a }); }}
                        className={`w-16 rounded-md border px-2 py-1.5 text-sm font-medium transition disabled:cursor-default ${
                          on ? (rev ? (isKey ? "border-emerald-600 bg-emerald-600 text-white" : "border-rose-500 bg-rose-500 text-white") : "border-brand-600 bg-brand-600 text-white")
                            : isKey ? "border-emerald-500 text-emerald-700" : "border-slate-300 bg-white text-slate-600 hover:bg-slate-50"}`}>
                        {val ? "Đúng" : "Sai"}
                      </button>
                    );
                  })}
                  {rev && (right ? <Check className="size-5 text-emerald-600" /> : <X className="size-5 text-rose-600" />)}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {c.type === "numeric" && (
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <div className={`flex items-center overflow-hidden rounded-lg border bg-white shadow-sm focus-within:ring-2 focus-within:ring-brand-100 ${rev ? (rev.result.status === "correct" ? "border-emerald-500" : "border-rose-400") : "border-slate-300 focus-within:border-brand-500"}`}>
            <input aria-label={`Đáp án câu ${number}`} className="w-40 px-3 py-2 text-base font-medium outline-none disabled:bg-slate-50" disabled={dis} inputMode="decimal" autoComplete="off" placeholder={dis ? "Bỏ trống" : "Nhập kết quả"}
              value={r.type === "numeric" ? (r.value ?? "") : ""} onChange={(e) => onChange({ type: "numeric", value: e.target.value })} />
            {c.unit && <span className="border-l border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-500">{c.unit}</span>}
          </div>
          {rev && key && <span className="text-sm">Đáp án đúng: <b className="text-emerald-700">{formatKey(key)}</b>{c.unit ? ` ${c.unit}` : ""}</span>}
        </div>
      )}

      {practice && !dis && (
        <div className="mt-5 flex justify-end">
          <button className="btn-secondary" disabled={!item.response || checking} onClick={onCheck}>
            <CheckCircle2 className="size-4" />{checking ? "Đang chấm…" : "Kiểm tra đáp án"}
          </button>
        </div>
      )}

      {rev && (
        <div className="mt-5 rounded-lg border border-brand-100 bg-brand-50/60 p-4 text-sm">
          <p className="flex items-center gap-2 font-semibold text-brand-900"><Lightbulb className="size-4" />Đáp án: {key ? formatKey(key) : "–"}</p>
          {rev.explanation ? <div className="mt-2 leading-relaxed whitespace-pre-line text-slate-700"><MathText text={rev.explanation} /></div> : <p className="mt-2 text-slate-500">Chưa có lời giải cho câu này.</p>}
        </div>
      )}
    </article>
  );
}
