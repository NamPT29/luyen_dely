import { redirect } from "next/navigation";
import { getCurrentUser, type SessionUser } from "./session";

export async function pageUser(): Promise<SessionUser> {
  const u = await getCurrentUser();
  if (!u) redirect("/login");
  return u;
}
export async function pageAdmin(): Promise<SessionUser> {
  const u = await pageUser();
  if (u.role !== "admin") redirect("/");
  return u;
}
