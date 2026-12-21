"use client";
import type { ItemView } from "@/services/attempts";
import { isComplete, isStarted } from "@/lib/format";
import { SECTION_META, type Section } from "./sections";

export type Cell = "empty" | "started" | "answered" | "correct" | "partial" | "wrong" | "blank";

export function cellState(it: ItemView): Cell {
  if (it.reveal) return it.reveal.result.status;
  if (isComplete(it.response)) return "answered";
  return isStarted(it.response) ? "started" : "empty";
}

const CELL_LABEL: Record<Cell, string> = {
  empty: "chưa làm", started: "chưa đủ ý", answered: "đã trả lời", correct: "đúng", partial: "đúng một phần", wrong: "sai", blank: "bỏ trống",
};

const CELL: Record<Cell, string> = {
  empty: "border-slate-300 bg-white text-slate-600 hover:border-slate-400",
  started: "border-brand-400 border-dashed bg-brand-50 text-brand-700",
  answered: "border-brand-600 bg-brand-600 text-white",
  correct: "border-emerald-500 bg-emerald-500 text-white",
  partial: "border-amber-400 bg-amber-400 text-white",
  wrong: "border-rose-500 bg-rose-500 text-white",
  blank: "border-slate-300 bg-slate-100 text-slate-500",
};

export function Palette({ sections, flags, onJump, reviewing, plain = false, practice = false }: { sections: Section[]; flags: Set<string>; onJump: (id: string) => void; reviewing: boolean; plain?: boolean; practice?: boolean }) {
  return (
    <div className="space-y-4">
      {sections.map((s) => (
        <div key={s.type}>
          {!plain && <p className="mb-2 text-xs font-semibold tracking-wide text-slate-500 uppercase">Phần {SECTION_META[s.type].roman}</p>}
          <div className="grid grid-cols-6 gap-1.5">
            {s.items.map(({ item, number }) => {
              const st = cellState(item);
              const flagged = flags.has(item.questionId) && !item.reveal;
              return (
                <button key={item.questionId} onClick={() => onJump(item.questionId)} title={`Câu ${number}`}
                  aria-label={`${plain ? "" : `Phần ${SECTION_META[s.type].roman} `}câu ${number}, ${CELL_LABEL[st]}${flagged ? ", đã đánh dấu" : ""}`}
                  className={`relative grid aspect-square place-items-center rounded-md border text-sm font-semibold transition ${CELL[st]}`}>
                  {number}
                  {flagged && <span className="absolute -top-1 -right-1 size-2.5 rounded-full bg-amber-400 ring-2 ring-white" />}
                </button>
              );
            })}
          </div>
        </div>
      ))}
      <div className="grid grid-cols-2 gap-x-3 gap-y-1.5 border-t border-slate-100 pt-3 text-xs text-slate-500">
        {(reviewing
          ? ([["correct", "Đúng"], ["partial", "Đúng một phần"], ["wrong", "Sai"], ["blank", "Bỏ trống"]] as const)
          : practice
            ? ([["correct", "Đúng"], ["wrong", "Sai"], ["answered", "Chưa kiểm tra"], ["empty", "Chưa làm"]] as const)
            : ([["answered", "Đã trả lời"], ["started", "Chưa đủ ý"], ["empty", "Chưa làm"]] as const)
        ).map(([k, label]) => (
          <span key={k} className="flex items-center gap-1.5"><span className={`size-3 rounded-sm border ${CELL[k]}`} />{label}</span>
        ))}
        {!reviewing && <span className="flex items-center gap-1.5"><span className="size-2.5 rounded-full bg-amber-400" />Đánh dấu</span>}
      </div>
    </div>
  );
}
