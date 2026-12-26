ALTER TABLE "exams" ADD COLUMN "grade" smallint;--> statement-breakpoint
ALTER TABLE "exams" ADD COLUMN "term" text;--> statement-breakpoint
UPDATE "exams" SET "grade" = substring("title" from 'Vật lí\s*(\d+)')::smallint WHERE "grade" IS NULL AND "title" ~ 'Vật lí\s*\d+';--> statement-breakpoint
UPDATE "exams" SET "term" = CASE
  WHEN "title" ~* 'giữa\s*(học\s*)?kì\s*(1|i)\M' THEN 'ghk1'
  WHEN "title" ~* 'giữa\s*(học\s*)?kì\s*(2|ii)\M' THEN 'ghk2'
  WHEN "title" ~* 'kì\s*(1|i)\M' THEN 'hk1'
  WHEN "title" ~* 'kì\s*(2|ii)\M' THEN 'hk2'
END WHERE "term" IS NULL;
