import type { NextConfig } from "next";

// Static export: `pnpm build` writes plain HTML/CSS/JS to `out/`.
// The Android app (Capacitor) bundles that folder, and the home server serves the same files to browsers.
// So no page may depend on a Next.js server to render it (see docs/ARCHITECTURE.md, D17).
const nextConfig: NextConfig = {
  output: "export",
};

export default nextConfig;
