"use client";
import { useEffect } from "react";

/** Nho lop dang xem (1 nam) de menu "Luyen chuyen de / Luyen de" mo dung lop. */
export function RememberGrade({ grade }: { grade: number }) {
  useEffect(() => { document.cookie = `lop=${grade}; path=/; max-age=31536000; samesite=lax`; }, [grade]);
  return null;
}
