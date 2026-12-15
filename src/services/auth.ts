import bcrypt from "bcryptjs";
import { eq, sql } from "drizzle-orm";
import { z } from "zod";
import { schema } from "@/db";
import { conflict, unauthorized } from "@/lib/http";
import type { Ctx } from "./context";

export const registerSchema = z.object({
  email: z.string().trim().toLowerCase().email().max(200),
  password: z.string().min(8, "Mật khẩu tối thiểu 8 ký tự").max(200),
  name: z.string().trim().min(1).max(100),
});
export const loginSchema = z.object({ email: z.string().trim().toLowerCase(), password: z.string().max(200) });

const DUMMY_HASH = bcrypt.hashSync("dummy-password", 10);

export async function registerStudent(ctx: Ctx, input: unknown) {
  const d = registerSchema.parse(input);
  const [exists] = await ctx.db.select({ id: schema.users.id }).from(schema.users).where(sql`lower(${schema.users.email}) = ${d.email}`);
  if (exists) throw conflict("Email đã được đăng ký");
  const passwordHash = await bcrypt.hash(d.password, 10);
  try {
    const [u] = await ctx.db.insert(schema.users).values({ email: d.email, name: d.name, passwordHash, role: "student" }).returning({ id: schema.users.id });
    return u!.id;
  } catch (e) {
    if (String((e as { code?: string }).code) === "23505" || /unique/i.test(String(e))) throw conflict("Email đã được đăng ký");
    throw e;
  }
}

export async function verifyLogin(ctx: Ctx, input: unknown) {
  const d = loginSchema.parse(input);
  const [u] = await ctx.db.select().from(schema.users).where(sql`lower(${schema.users.email}) = ${d.email}`);
  const ok = await bcrypt.compare(d.password, u?.passwordHash ?? DUMMY_HASH);
  if (!u || !ok) throw unauthorized("Email hoặc mật khẩu không đúng");
  return u.id;
}

export async function createAdmin(ctx: Ctx, email: string, password: string, name = "Admin") {
  const hash = await bcrypt.hash(password, 10);
  const em = email.trim().toLowerCase();
  const [u] = await ctx.db.select({ id: schema.users.id }).from(schema.users).where(eq(sql`lower(${schema.users.email})`, em));
  if (u) {
    await ctx.db.update(schema.users).set({ role: "admin", passwordHash: hash }).where(eq(schema.users.id, u.id));
    return u.id;
  }
  const [r] = await ctx.db.insert(schema.users).values({ email: em, name, passwordHash: hash, role: "admin" }).returning({ id: schema.users.id });
  return r!.id;
}
