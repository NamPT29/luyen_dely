import "./load-env.mts";
import { DEFAULT_CHAPTERS } from "../src/db/chapters";
import { getDb } from "../src/db";
import { createAdmin } from "../src/services/auth";
import { makeCtx } from "../src/services/context";
import { seedChapters } from "../src/services/questions";

const ctx = makeCtx(getDb());
await seedChapters(ctx, DEFAULT_CHAPTERS);
console.log(`chuong: ${DEFAULT_CHAPTERS.length}`);

const { ADMIN_EMAIL, ADMIN_PASSWORD } = process.env;
if (ADMIN_EMAIL && ADMIN_PASSWORD) {
  if (ADMIN_PASSWORD.length < 8) throw new Error("ADMIN_PASSWORD toi thieu 8 ky tu");
  await createAdmin(ctx, ADMIN_EMAIL, ADMIN_PASSWORD);
  console.log(`admin: ${ADMIN_EMAIL}`);
} else {
  console.log("Bo qua admin (dat ADMIN_EMAIL va ADMIN_PASSWORD de tao).");
}
process.exit(0);
