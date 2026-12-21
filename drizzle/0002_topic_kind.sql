DROP INDEX "topics_chapter_title_uq";--> statement-breakpoint
ALTER TABLE "topics" ADD COLUMN "kind" text DEFAULT 'quantitative' NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "topics_chapter_kind_title_uq" ON "topics" USING btree ("chapter_id","kind","title");