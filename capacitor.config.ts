import type { CapacitorConfig } from "@capacitor/cli";

// The Android app bundles the static build in `out/` (run `pnpm build` first).
// appId is the app's permanent identity on the phone: changing it later installs a separate app with separate data.
const config: CapacitorConfig = {
  appId: "com.devswann.questlog",
  appName: "Quest Log",
  webDir: "out",
};

export default config;
