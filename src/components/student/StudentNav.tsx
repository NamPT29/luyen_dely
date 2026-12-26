"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { BookMarked, ClipboardList, History, House, Layers } from "lucide-react";

const ITEMS = [
  { href: "/", label: "Trang chủ", short: "Trang chủ", icon: House, match: (p: string) => p === "/" },
  { href: "/chuyen-de", label: "Luyện chuyên đề", short: "Chuyên đề", icon: Layers, match: (p: string) => /^\/lop\/\d+\/chuyen-de/.test(p) || p.startsWith("/chapters/") || p === "/chuyen-de" },
  { href: "/luyen-de", label: "Luyện đề", short: "Luyện đề", icon: ClipboardList, match: (p: string) => /^\/lop\/\d+\/luyen-de/.test(p) || p === "/luyen-de" },
  { href: "/wrong", label: "Sổ câu sai", short: "Câu sai", icon: BookMarked, match: (p: string) => p.startsWith("/wrong") },
  { href: "/history", label: "Lịch sử", short: "Lịch sử", icon: History, match: (p: string) => p.startsWith("/history") },
];

/** Menu hoc sinh tren thanh dau trang (may tinh). */
export function StudentTopNav({ compact = false }: { compact?: boolean }) {
  const path = usePathname();
  return (
    <>
      {ITEMS.map((it) => {
        const active = it.match(path);
        return (
          <Link key={it.href} href={it.href} aria-current={active ? "page" : undefined}
            className={`shrink-0 rounded-md whitespace-nowrap ${compact ? "px-2.5" : "px-3"} py-2 text-sm font-medium transition ${active ? "bg-brand-50 text-brand-700" : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"}`}>
            {compact ? it.short : it.label}
          </Link>
        );
      })}
    </>
  );
}

/** Thanh tab duoi man hinh tren dien thoai. An trong trang lam bai (da co thanh nop bai rieng). */
export function StudentBottomNav() {
  const path = usePathname();
  if (path.startsWith("/attempts/") || path.startsWith("/admin") || path === "/login" || path === "/register") return null;
  return (
    <>
      <div className="h-16 md:hidden" aria-hidden />
      <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden" aria-label="Điều hướng">
        <ul className="grid grid-cols-5">
          {ITEMS.map((it) => {
            const active = it.match(path);
            const Icon = it.icon;
            return (
              <li key={it.href}>
                <Link href={it.href} aria-current={active ? "page" : undefined}
                  className={`flex flex-col items-center gap-0.5 py-2 text-[11px] font-medium ${active ? "text-brand-700" : "text-slate-500"}`}>
                  <span className={`grid h-7 w-12 place-items-center rounded-full transition ${active ? "bg-brand-100" : ""}`}><Icon className="size-5" /></span>
                  {it.short}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </>
  );
}
