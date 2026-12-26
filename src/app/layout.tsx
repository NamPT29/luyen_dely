import "katex/dist/katex.min.css";
import "./globals.css";
import type { Metadata } from "next";
import { Be_Vietnam_Pro } from "next/font/google";
import Link from "next/link";
import { Atom } from "lucide-react";
import { getCurrentUser } from "@/lib/session";
import { LogoutButton } from "@/components/LogoutButton";
import { NavLinks } from "@/components/NavLinks";
import { StudentBottomNav, StudentTopNav } from "@/components/student/StudentNav";

const font = Be_Vietnam_Pro({ subsets: ["vietnamese", "latin"], weight: ["400", "500", "600", "700"], display: "swap", variable: "--font-be-vietnam" });

export const metadata: Metadata = { title: { default: "Luyện Lý – Luyện đề Vật lí 10, 11, 12", template: "%s · Luyện Lý" } };

const ADMIN_LINKS = [
  { href: "/admin", label: "Câu hỏi" },
  { href: "/admin/import", label: "Nhập câu hỏi" },
  { href: "/admin/exams", label: "Đề thi" },
];

const ADMIN_HREFS = ADMIN_LINKS.map((l) => l.href);

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const user = await getCurrentUser().catch(() => null);
  return (
    <html lang="vi" className={font.variable}>
      <body className="min-h-screen font-sans">
        <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/90 backdrop-blur">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-6 px-4">
            <Link href="/" className="flex h-16 shrink-0 items-center gap-2 font-bold text-slate-900">
              <span className="grid size-8 place-items-center rounded-lg bg-brand-600 text-white"><Atom className="size-5" /></span>
              <span>Luyện <span className="text-brand-600">Lý</span></span>
            </Link>
            {user && (
              <nav className={`order-last -mx-1 w-full min-w-0 items-center gap-1 overflow-x-auto px-1 pb-2 md:order-none md:flex md:w-auto md:flex-1 md:pb-0 ${user.role === "admin" ? "flex" : "hidden"}`} aria-label="Điều hướng chính">
                <span className="hidden shrink-0 items-center gap-0.5 md:flex"><StudentTopNav compact={user.role === "admin"} /></span>
                {user.role === "admin" && (
                  <>
                    <span className="mx-2 hidden h-5 w-px shrink-0 bg-slate-200 md:block" aria-hidden />
                    <span className="hidden shrink-0 text-xs font-semibold tracking-wide whitespace-nowrap text-slate-400 uppercase 2xl:inline">Quản trị</span>
                    <NavLinks links={ADMIN_LINKS} all={ADMIN_HREFS} />
                  </>
                )}
              </nav>
            )}
            <div className="ml-auto flex h-16 shrink-0 items-center gap-2">
              {user ? (
                <>
                  <div className="hidden items-center gap-2 md:flex">
                    <span className="grid size-8 place-items-center rounded-full bg-brand-100 text-sm font-semibold text-brand-700">{user.name.trim().charAt(0).toUpperCase()}</span>
                    <div className="leading-tight">
                      <p className="text-sm font-medium text-slate-900">{user.name}</p>
                      <p className="text-xs text-slate-500">{user.role === "admin" ? "Quản trị viên" : "Học sinh"}</p>
                    </div>
                  </div>
                  <LogoutButton />
                </>
              ) : (
                <>
                  <Link href="/login" className="btn-ghost">Đăng nhập</Link>
                  <Link href="/register" className="btn">Đăng ký</Link>
                </>
              )}
            </div>
          </div>
        </header>
        <main className="mx-auto max-w-6xl px-4 py-6 md:py-8">{children}</main>
        {user && <StudentBottomNav />}
      </body>
    </html>
  );
}
