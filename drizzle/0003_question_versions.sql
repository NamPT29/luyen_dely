CREATE TABLE "question_versions" (
	"question_id" uuid NOT NULL,
	"version" integer NOT NULL,
	"content" jsonb NOT NULL,
	"answer_key" jsonb NOT NULL,
	"explanation" text,
	CONSTRAINT "question_versions_question_id_version_pk" PRIMARY KEY("question_id","version")
);
--> statement-breakpoint
ALTER TABLE "question_versions" ADD CONSTRAINT "question_versions_question_id_questions_id_fk" FOREIGN KEY ("question_id") REFERENCES "public"."questions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "attempt_items" ADD COLUMN "version" integer;--> statement-breakpoint
-- Chuyen ban chup trong bai lam cu sang question_versions: moi noi dung khac nhau cua mot cau luu 1 lan.
-- Ban chup trung noi dung hien tai -> dung so version hien tai; ban cu khac -> so am rieng (-1, -2, ...).
INSERT INTO "question_versions" ("question_id", "version", "content", "answer_key", "explanation")
SELECT s.question_id,
	CASE WHEN s.same THEN s.qv
		ELSE -(row_number() OVER (PARTITION BY s.question_id, s.same ORDER BY md5(s.content_snapshot::text || s.key_snapshot::text || coalesce(s.explanation_snapshot, ''))))::int
	END,
	s.content_snapshot, s.key_snapshot, s.explanation_snapshot
FROM (
	SELECT DISTINCT i.question_id, i.content_snapshot, i.key_snapshot, i.explanation_snapshot, q.version AS qv,
		(q.content = i.content_snapshot AND q.answer_key = i.key_snapshot AND q.explanation IS NOT DISTINCT FROM i.explanation_snapshot) AS same
	FROM "attempt_items" i JOIN "questions" q ON q.id = i.question_id
) s;--> statement-breakpoint
UPDATE "attempt_items" i SET "version" = v.version
FROM "question_versions" v
WHERE v.question_id = i.question_id AND v.content = i.content_snapshot AND v.answer_key = i.key_snapshot
	AND v.explanation IS NOT DISTINCT FROM i.explanation_snapshot;--> statement-breakpoint
ALTER TABLE "attempt_items" ALTER COLUMN "version" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "attempt_items" ADD CONSTRAINT "attempt_items_question_id_version_question_versions_question_id_version_fk" FOREIGN KEY ("question_id","version") REFERENCES "public"."question_versions"("question_id","version") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "attempt_items" DROP COLUMN "content_snapshot";--> statement-breakpoint
ALTER TABLE "attempt_items" DROP COLUMN "key_snapshot";--> statement-breakpoint
ALTER TABLE "attempt_items" DROP COLUMN "explanation_snapshot";
