import Link from "next/link";
import { ClipboardList, FileSpreadsheet, FileText } from "lucide-react";

export function ImportTabs({ active }: { active: "excel" | "word" | "exam" }) {
  const tab = (key: "excel" | "word" | "exam", href: string, label: string, Icon: typeof FileText) => (
    <Link href={href} aria-current={active === key ? "page" : undefined}
      className={`flex items-center gap-2 rounded-md px-3 py-1.5 text-sm font-medium ${active === key ? "bg-white text-slate-900 shadow-sm" : "text-slate-500 hover:text-slate-700"}`}>
      <Icon className="size-4" />{label}
    </Link>
  );
  return (
    <div className="mb-6 inline-flex gap-1 rounded-lg bg-slate-100 p-1">
      {tab("excel", "/admin/import", "Ngân hàng câu hỏi (Excel)", FileSpreadsheet)}
      {tab("word", "/admin/import/word", "Tài liệu chuyên đề (Word)", FileText)}
      {tab("exam", "/admin/import/exam", "Đề thi (Word)", ClipboardList)}
    </div>
  );
}
