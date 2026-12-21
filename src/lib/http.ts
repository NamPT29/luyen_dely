import { NextResponse } from "next/server";
import { ZodError } from "zod";

export class HttpError extends Error {
  constructor(public status: number, message: string, public code?: string) {
    super(message);
  }
}
export const badRequest = (m: string) => new HttpError(400, m);
export const unauthorized = (m = "Chưa đăng nhập") => new HttpError(401, m);
export const forbidden = (m = "Không có quyền") => new HttpError(403, m);
export const notFound = (m = "Không tìm thấy") => new HttpError(404, m);
export const conflict = (m: string, code?: string) => new HttpError(409, m, code);

/** Boc route handler: doi loi nghiep vu -> JSON. Khong lo chi tiet loi noi bo. */
export function handle<A extends unknown[]>(fn: (...args: A) => Promise<unknown>) {
  return async (...args: A): Promise<Response> => {
    try {
      const req = args[0];
      if (req instanceof Request && !["GET", "HEAD", "OPTIONS"].includes(req.method)) {
        // chong CSRF: yeu cau doi trang thai phai cung origin
        const origin = req.headers.get("origin");
        if (origin && new URL(origin).host !== req.headers.get("host")) throw forbidden("Origin không hợp lệ");
      }
      const out = await fn(...args);
      if (out instanceof Response) return out;
      return NextResponse.json(out ?? { ok: true });
    } catch (e) {
      if (e instanceof HttpError) return NextResponse.json({ error: e.message, code: e.code }, { status: e.status });
      if (e instanceof ZodError) {
        return NextResponse.json({ error: "Dữ liệu không hợp lệ", issues: e.issues.map((i) => ({ path: i.path.join("."), message: i.message })) }, { status: 400 });
      }
      console.error(e);
      const hint = process.env.NODE_ENV === "production" ? null : dbHint(e);
      return NextResponse.json({ error: hint ? `Lỗi máy chủ: ${hint}` : "Lỗi máy chủ" }, { status: 500 });
    }
  };
}

/** Loi cau hinh/ket noi CSDL hay gap khi chay tren may (chi hien khi dev, khong lo chi tiet). */
export function dbHint(e: unknown): string | null {
  for (let cur: unknown = e, i = 0; cur && i < 5; cur = (cur as { cause?: unknown }).cause, i++) {
    const { code, message } = cur as { code?: string; message?: string };
    if (code === "ECONNREFUSED") return "không kết nối được PostgreSQL – kiểm tra dịch vụ PostgreSQL đã chạy chưa";
    if (code === "ENOTFOUND") return "sai địa chỉ máy chủ trong DATABASE_URL (file .env)";
    if (code === "28P01" || code === "28000") return "sai tên đăng nhập hoặc mật khẩu PostgreSQL trong DATABASE_URL (file .env)";
    if (code === "3D000") return "chưa có cơ sở dữ liệu – tạo database rồi chạy: npm run db:migrate";
    if (code === "42P01" || code === "42703") return "cơ sở dữ liệu chưa cập nhật – chạy: npm run db:migrate";
    if (message?.includes("DATABASE_URL")) return "chưa có file .env với DATABASE_URL ở thư mục dự án";
  }
  return null;
}

export async function readJson(req: Request): Promise<unknown> {
  try {
    return await req.json();
  } catch {
    throw badRequest("JSON không hợp lệ");
  }
}
