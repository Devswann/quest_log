import { Capacitor, registerPlugin } from "@capacitor/core";

const LocalNetwork = registerPlugin<{ request(): Promise<{ allowed: boolean }> }>("LocalNetwork");

// Android 17 and later block apps from the home network until the user allows it. Asks if needed.
// Browsers and earlier Android versions need no permission.
export async function allowLocalNetwork() {
  if (!Capacitor.isNativePlatform()) return true;
  return (await LocalNetwork.request()).allowed;
}
