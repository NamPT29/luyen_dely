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
      return NextResponse.json({ error: "Lỗi máy chủ" }, { status: 500 });
    }
  };
}

export async function readJson(req: Request): Promise<unknown> {
  try {
    return await req.json();
  } catch {
    throw badRequest("JSON không hợp lệ");
  }
}
