import type { NextConfig } from "next";

/**
 * Base path for GitHub Pages project sites (e.g. "/world-model-intelligence").
 * Configured at build time via the NEXT_PUBLIC_BASE_PATH environment variable.
 * Leave unset for local development (results in no prefix).
 * Repository names are never hardcoded in application code.
 */
const basePath = process.env.NEXT_PUBLIC_BASE_PATH?.replace(/\/$/, "") ?? "";

const nextConfig: NextConfig = {
  // Separate build dirs so `next dev` and `next build` never clobber each
  // other's chunks when both are used on the same checkout.
  distDir: process.env.NODE_ENV === "production" ? ".next" : ".next-dev",
  output: "export",
  trailingSlash: true,
  images: { unoptimized: true },
  ...(basePath ? { basePath, assetPrefix: basePath } : {}),
};

export default nextConfig;
