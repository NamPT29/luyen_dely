import "katex/dist/katex.min.css";
import "./globals.css";
import type { Metadata } from "next";
import Link from "next/link";
import { getCurrentUser } from "@/lib/session";
import { LogoutButton } from "@/components/LogoutButton";

export const metadata: Metadata = { title: "Luyện đề Vật lý 10" };

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const user = await getCurrentUser().catch(() => null);
  return (
    <html lang="vi">
      <body>
        <header className="border-b bg-white">
          <nav className="mx-auto flex max-w-4xl items-center gap-4 px-4 py-3 text-sm">
            <Link href="/" className="font-semibold">Luyện đề Lý 10</Link>
            {user && <><Link href="/history">Lịch sử</Link><Link href="/wrong">Sổ câu sai</Link></>}
            {user?.role === "admin" && <><Link href="/admin">Câu hỏi</Link><Link href="/admin/import">Nhập Excel</Link><Link href="/admin/exams">Đề thi</Link></>}
            <span className="ml-auto flex items-center gap-3">
              {user ? <><span>{user.name}</span><LogoutButton /></> : <><Link href="/login">Đăng nhập</Link><Link href="/register">Đăng ký</Link></>}
            </span>
          </nav>
        </header>
        <main className="mx-auto max-w-4xl px-4 py-6">{children}</main>
      </body>
    </html>
  );
}
