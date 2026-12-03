import type { NextConfig } from "next";

// Statik eksport: `npm run build` natijasi `out/` papkasiga tushadi va
// Netlify, Cloudflare Pages yoki oddiy nginx'da serverlarsiz ishlaydi.
const nextConfig: NextConfig = {
  output: "export",
  trailingSlash: true,
  images: { unoptimized: true },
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
