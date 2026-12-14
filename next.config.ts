import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: [
    "tesseract.js",
    "pdf-to-img",
    "unpdf",
    "@napi-rs/canvas",
    "@prisma/client",
    "exceljs",
  ],
  outputFileTracingIncludes: {
    "/api/documents": ["./assets/tessdata/**/*"],
  },
};

export default nextConfig;
