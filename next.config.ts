import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Static export so Electron can ship a folder of HTML/CSS/JS
  // served by a tiny built-in HTTP server (no Node runtime needed at runtime).
  output: "export",
  // Next.js tries to optimize images via a server route; not available in export.
  images: { unoptimized: true },
  typescript: {
    ignoreBuildErrors: true,
  },
  reactStrictMode: false,
  // Static export needs a trailing slash so relative asset URLs resolve
  // correctly when served from a sub-path.
  trailingSlash: true,
};

export default nextConfig;
