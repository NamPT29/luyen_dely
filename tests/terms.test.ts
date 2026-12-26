import { describe, expect, it } from "vitest";
import { detectTerm, shortExamTitle } from "@/lib/terms";

describe("kì thi của đề", () => {
  it("đoán kì từ tên đề, giữa kì xét trước cuối kì", () => {
    expect(detectTerm("Đề giữa học kì 1 – Số 01")).toBe("ghk1");
    expect(detectTerm("ĐỀ GIỮA KÌ II")).toBe("ghk2");
    expect(detectTerm("Đề thi thử số 1 – Học kì I")).toBe("hk1");
    expect(detectTerm("Đề cuối học kì 2 – Số 3")).toBe("hk2");
    expect(detectTerm("Kiểm tra 15 phút – Động học")).toBeNull();
  });
  it("tên gọn trên thẻ đề", () => {
    expect(shortExamTitle("Vật lí 11 – Đề giữa học kì 1 – Số 01")).toBe("Đề số 01");
    expect(shortExamTitle("Kiểm tra 15 phút – Động học")).toBe("Kiểm tra 15 phút – Động học");
  });
});
