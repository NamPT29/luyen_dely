"use client";
import { LogOut } from "lucide-react";

export function LogoutButton() {
  return (
    <button className="btn-ghost" title="Đăng xuất" onClick={async () => { await fetch("/api/auth/logout", { method: "POST" }); location.href = "/login"; }}>
      <LogOut className="size-4" /><span className="hidden sm:inline">Đăng xuất</span>
    </button>
  );
}
