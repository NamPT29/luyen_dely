import type { NextConfig } from "next";

const config: NextConfig = {
  // exceljs / bcryptjs run on the server only.
  serverExternalPackages: ["exceljs", "postgres"],
};

export default config;
