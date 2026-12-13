import type { NextConfig } from "next";

// GitHub Pages serves project sites from /<repo-name>. The deploy workflow
// sets PAGES_BASE_PATH; locally it is empty so `npm run dev` stays at "/".
const basePath = process.env.PAGES_BASE_PATH || "";

const nextConfig: NextConfig = {
  // Fully static site: `next build` writes plain HTML/CSS/JS to ./out.
  // (cacheComponents and partialPrefetching are not supported with static export.)
  output: "export",
  basePath,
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
