"use client";

import { Capacitor, registerPlugin, type PluginListenerHandle } from "@capacitor/core";
import { useEffect, useRef, useState } from "react";
import { offeredUpdate } from "@/lib/updates";

type Update = NonNullable<ReturnType<typeof offeredUpdate>>;
const AppUpdate = registerPlugin<{
  version(): Promise<{ code: number }>;
  install(options: Update & { address: string }): Promise<void>;
  addListener(event: "progress", listener: (data: { percent: number }) => void): Promise<PluginListenerHandle>;
}>("AppUpdate");

async function readDetails(address: string, signal: AbortSignal) {
  const response = await fetch(address + "/api/v1/update", {
    signal, credentials: "omit", redirect: "error", cache: "no-store",
  });
  if (!response.ok || !response.body) return null;
  // Bound the decoded response even for a chunked or compressed reply.
  const reader = response.body.getReader();
  const bytes = new Uint8Array(1024);
  let size = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) return JSON.parse(new TextDecoder().decode(bytes.subarray(0, size)));
      if (size + value.length > bytes.length) return null;
      bytes.set(value, size);
      size += value.length;
    }
  } finally {
    await reader.cancel();
  }
}

export function useAppUpdate(address: string) {
  const [offer, setOffer] = useState<Update | null>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState("");
  const installing = useRef(false);

  useEffect(() => {
    setOffer(null);
    setError("");
    if (!address || Capacitor.getPlatform() !== "android") return;
    let controller: AbortController | undefined;

    async function opened() {
      // Settings and the installer also bring the app back to the front.
      if (document.hidden || installing.current) return;
      controller?.abort();
      const request = new AbortController();
      controller = request;
      const timer = setTimeout(() => request.abort(), 10000);
      let found: Update | null = null;
      try {
        const { code } = await AppUpdate.version();
        found = offeredUpdate(await readDetails(address, request.signal), code);
      } catch {
        // The server may be offline, out of range or running an older release.
      } finally {
        clearTimeout(timer);
      }
      if (controller !== request || installing.current) return;
      setOffer(found);
      // Returning from Settings or the installer lands here too, so a failed install keeps its message.
      if (!found) setError("");
    }

    void opened();
    document.addEventListener("visibilitychange", opened);
    return () => {
      controller?.abort();
      controller = undefined;
      document.removeEventListener("visibilitychange", opened);
    };
  }, [address]);

  async function install() {
    if (!offer || installing.current) return;
    installing.current = true;
    setProgress(0);
    setError("");
    let listener: PluginListenerHandle | undefined;
    try {
      listener = await AppUpdate.addListener("progress", event => setProgress(event.percent));
      await AppUpdate.install({ address, ...offer });
      setOffer(null);
    } catch (failure) {
      setError(failure && typeof failure === "object" && "code" in failure && failure.code === "INSTALL"
        ? "Install didn’t finish. Allow installs from Quest Log. On Samsung, turn off Auto Blocker for the update, then turn it back on."
        : "Couldn’t download or verify the update. Check your connection and try again.");
    } finally {
      void listener?.remove();
      installing.current = false;
      setProgress(null);
    }
  }

  function later() {
    setOffer(null);
    setError("");
  }

  const busy = progress !== null;
  // Announced by screen readers, so it leaves out the changing percentage.
  const announcement = !offer ? "" : !busy ? error || `Version ${offer.version} is ready`
    : progress === 100 ? "Checking update…" : "Downloading update…";
  const message = busy && progress < 100 ? `${announcement} ${progress}%` : announcement;
  return { offered: Boolean(offer), message, announcement, busy, error, install, later };
}
