import { describe, expect, it } from "vitest";
import { dbHint } from "@/lib/http";

describe("gợi ý lỗi cơ sở dữ liệu", () => {
  it("nhận ra lỗi kết nối / mật khẩu / chưa migrate, kể cả khi bị bọc trong cause", () => {
    const wrap = (cause: object) => Object.assign(new Error("Failed query"), { cause });
    expect(dbHint(wrap({ code: "ECONNREFUSED" }))).toMatch(/PostgreSQL/);
    expect(dbHint(wrap({ code: "28P01" }))).toMatch(/mật khẩu/);
    expect(dbHint(wrap({ code: "42703" }))).toMatch(/db:migrate/);
    expect(dbHint(new Error("DATABASE_URL chua duoc cau hinh"))).toMatch(/\.env/);
    expect(dbHint(new Error("khác"))).toBeNull();
  });
});
