import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  distDir: process.env.LEADFORGE_PLAYWRIGHT === "1" ? ".next/playwright" : ".next",
  allowedDevOrigins: ["127.0.0.1", "localhost"],
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
