"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

const matches = (path: string, href: string) => (href === "/" ? path === "/" : path === href || path.startsWith(href + "/"));

/** `all`: moi lien ket tren thanh dieu huong, de chi sang muc khop dai nhat (vd /admin vs /admin/import). */
export function NavLinks({ links, all }: { links: { href: string; label: string }[]; all: string[] }) {
  const path = usePathname();
  const best = all.filter((h) => matches(path, h)).sort((a, b) => b.length - a.length)[0];
  return (
    <>
      {links.map((l) => {
        const active = l.href === best;
        return (
          <Link key={l.href} href={l.href} aria-current={active ? "page" : undefined}
            className={`relative shrink-0 rounded-md px-3 py-2 text-sm font-medium transition ${active ? "text-brand-700 bg-brand-50" : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"}`}>
            {l.label}
          </Link>
        );
      })}
    </>
  );
}
