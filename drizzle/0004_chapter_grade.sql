ALTER TABLE "chapters" ADD COLUMN "grade" smallint DEFAULT 10 NOT NULL;--> statement-breakpoint
-- Chuong Vat li 11, 12 (Vercel chi chay migrate khi deploy nen tao san o day)
INSERT INTO "chapters" ("slug", "name", "grade", "position") VALUES
  ('l11-dao-dong', 'Chương 1. Dao động', 11, 1),
  ('l11-song', 'Chương 2. Sóng', 11, 2),
  ('l11-dien-truong', 'Chương 3. Điện trường', 11, 3),
  ('l11-dong-dien', 'Chương 4. Dòng điện, mạch điện', 11, 4),
  ('l12-vat-li-nhiet', 'Chương 1. Vật lí nhiệt', 12, 1),
  ('l12-khi-li-tuong', 'Chương 2. Khí lí tưởng', 12, 2),
  ('l12-tu-truong', 'Chương 3. Từ trường', 12, 3),
  ('l12-hat-nhan', 'Chương 4. Vật lí hạt nhân và phóng xạ', 12, 4)
ON CONFLICT ("slug") DO NOTHING;
