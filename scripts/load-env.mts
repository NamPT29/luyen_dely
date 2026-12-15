// Doc .env / .env.local giong het cach Next.js doc, de cac script dung chung cau hinh voi `npm run dev`.
import nextEnv from "@next/env";

nextEnv.loadEnvConfig(process.cwd());
if (!process.env.DATABASE_URL) {
  console.error("Thieu DATABASE_URL. Tao file .env o thu muc goc du an (xem .env.example).");
  process.exit(1);
}
