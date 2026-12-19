import type { CapacitorConfig } from "@capacitor/cli";

// The Android app bundles the static build in `out/` (run `pnpm build` first).
// appId is the app's permanent identity on the phone: changing it later installs a separate app with separate data.
const config: CapacitorConfig = {
  appId: "com.devswann.questlog",
  appName: "Quest Log",
  // An HTTPS WebView would block requests to a plain HTTP home server as mixed content.
  server: { androidScheme: "http" },
  webDir: "out",
  // "DARK" means light status bar icons, for our dark leather background.
  plugins: { SystemBars: { style: "DARK" } },
};

export default config;
