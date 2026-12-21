"use client";
import { useEffect, useState } from "react";
import { X, ZoomIn } from "lucide-react";

/** Anh de bai (vd chup tu PDF). Cham de xem co lon (tren dien thoai chu trong anh rat nho). */
export function QuestionImage({ id, className = "", imgClassName = "", compact = false }: { id: string; className?: string; imgClassName?: string; compact?: boolean }) {
  const [zoom, setZoom] = useState(false);
  const src = `/api/images/${id}`;
  useEffect(() => {
    if (!zoom) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setZoom(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [zoom]);
  return (
    <>
      <button type="button" onClick={() => setZoom(true)} className={`group relative block w-full cursor-zoom-in text-left ${className}`} aria-label="Phóng to ảnh đề bài">
        {/* eslint-disable-next-line @next/next/no-img-element -- anh phuc vu tu API co kiem tra dang nhap */}
        <img src={src} alt="Đề bài" loading="lazy" className={`block h-auto max-w-full rounded-lg border border-slate-200 bg-white ${imgClassName}`} />
        {!compact && <span className="mt-1 flex items-center gap-1 text-xs text-slate-400 sm:hidden"><ZoomIn className="size-3.5" />Chạm vào ảnh để phóng to</span>}
        <span className="absolute top-2 right-2 hidden rounded-md bg-slate-900/70 p-1 text-white opacity-0 transition group-hover:opacity-100 sm:block"><ZoomIn className="size-4" /></span>
      </button>
      {zoom && (
        <div className="fixed inset-0 z-50 flex flex-col bg-slate-900/90" role="dialog" aria-modal="true" aria-label="Ảnh đề bài" onClick={() => setZoom(false)}>
          <div className="flex justify-end p-2"><button className="rounded-full bg-white/10 p-2 text-white" aria-label="Đóng" onClick={() => setZoom(false)}><X className="size-5" /></button></div>
          {/* cuon ngang/doc va pinch-zoom tu nhien tren dien thoai */}
          <div className="flex-1 overflow-auto p-3" onClick={(e) => { if (e.target !== e.currentTarget) e.stopPropagation(); }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={src} alt="Đề bài" className="mx-auto block h-auto w-[900px] max-w-none rounded-lg bg-white lg:w-auto lg:max-w-full" />
          </div>
        </div>
      )}
    </>
  );
}
