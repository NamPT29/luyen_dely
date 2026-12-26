import { describe, expect, it } from "vitest";
import { groupLessons } from "@/lib/lessons";

const g = (titles: string[]) => groupLessons(titles.map((title) => ({ title }))).map((x) => [x.lesson, x.items.map((i) => i.section)]);

describe("gom chuyên đề theo bài ở trang chương", () => {
  it("tên bài là phần đầu chung; chuyên đề nhập sau vẫn vào đúng bài", () => {
    expect(g([
      "Bài 1. Dòng điện – Điện trở – Dòng điện",
      "Bài 1. Dòng điện – Điện trở – Bài tập rèn luyện",
      "Bài 4. Điện năng – Công suất điện – Ví dụ",
      "250 câu trắc nghiệm Dòng điện – Mạch điện",
      "Ôn tập Dòng điện – Điện trở",
      "Bài 1. Dòng điện – Điện trở – Đúng/Sai tổng hợp",
      "Bài 4. Điện năng – Công suất điện – Đúng/Sai tổng hợp",
    ])).toEqual([
      ["Bài 1. Dòng điện – Điện trở", ["Dòng điện", "Bài tập rèn luyện", "Đúng/Sai tổng hợp"]],
      ["Bài 4. Điện năng – Công suất điện", ["Ví dụ", "Đúng/Sai tổng hợp"]],
      [null, ["250 câu trắc nghiệm Dòng điện – Mạch điện", "Ôn tập Dòng điện – Điện trở"]],
    ]);
  });

  it("tên dạng có dấu –, bài chỉ 1 chuyên đề, tên không có mục", () => {
    expect(g([
      "Bài 1. Đại cương dao động điều hòa – Dạng 1. Xác định đại lượng – Ví dụ minh họa",
      "Bài 1. Đại cương dao động điều hòa – Bài tập",
      "Bài 6. Tụ điện – Ghép tụ",
      "Bài 7. Ôn tập",
    ])).toEqual([
      ["Bài 1. Đại cương dao động điều hòa", ["Dạng 1. Xác định đại lượng – Ví dụ minh họa", "Bài tập"]],
      ["Bài 6. Tụ điện", ["Ghép tụ"]],
      ["Bài 7. Ôn tập", ["Bài 7. Ôn tập"]],
    ]);
  });
});
