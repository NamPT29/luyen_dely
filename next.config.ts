import type { NextConfig } from "next";

const config: NextConfig = {
  // exceljs / bcryptjs / sharp (ghep anh khi nhap Word) run on the server only.
  serverExternalPackages: ["exceljs", "postgres", "sharp"],
};

export default config;
