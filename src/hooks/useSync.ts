"use client";

import { useEffect, useRef, useState } from "react";
import { buildRequest, decodeResponse } from "@/lib/sync";
import { commitResponse } from "./journal";
import type { useJournal } from "./useJournal";

export function useSync({ status, settings, waiting, edit, reload, write }: ReturnType<typeof useJournal>) {
  const { address, token, rejected } = settings;
  const [syncing, setSyncing] = useState(false);
  const [failure, setFailure] = useState("");
  const [notices, setNotices] = useState<string[]>([]);
  const [announcement, setAnnouncement] = useState("");
  const recovering = useRef(false);
  const run = useRef<() => void>(() => {});
  const onEdit = useRef<() => void>(() => {});
  const enabled = status === "ready" && Boolean(address) && !rejected;

  useEffect(() => {
    setSyncing(false);
    if (!enabled) {
      setFailure("");
      return;
    }
    let disposed = false;
    let running = false;
    let again = false;
    let controller: AbortController | undefined;
    let retry: ReturnType<typeof setTimeout> | undefined;
    let delay = 5000;

    async function sync() {
      if (disposed) return;
      if (running) { again = true; return; }
      clearTimeout(retry);
      retry = undefined;
      running = true;
      setSyncing(true);
      try {
        let snapshot = await reload();
        while (snapshot && !disposed) {
          const used = snapshot.settings;
          if (used.address !== address || used.token !== token || used.rejected) return;
          if (!navigator.onLine) throw new Error("Offline");
          const request = buildRequest(snapshot.waiting, used.lastRevision);
          controller = new AbortController();
          const timeout = setTimeout(() => controller?.abort(), 10000);
          let response;
          try {
            const result = await fetch(address + "/api/v1/sync", {
              method: "POST", redirect: "error", credentials: "omit", signal: controller.signal,
              headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
              body: JSON.stringify(request),
            });
            if (result.status === 401) response = "rejected" as const;
            else {
              if (!result.ok) throw new Error("Sync failed");
              response = decodeResponse(await result.json(), request, used);
            }
          } finally { clearTimeout(timeout); }
          if (disposed) return;
          const saved = await write(db => commitResponse(db, used, request, response));
          if (!saved || disposed) return;
          snapshot = saved.snapshot;
          if (saved.result === null) continue; // A different tab advanced the cursor.
          if (saved.result.notices.length) {
            const names = saved.result.notices.map(q => q.questName);
            setNotices(current => [...current, ...names]);
          }
          if (response !== "rejected") {
            setFailure("");
            if (recovering.current) {
              recovering.current = false;
              setAnnouncement("Sync restored");
            }
          }
          delay = 5000;
          if (response === "rejected" || (!saved.result.reset && !snapshot.waiting.length)) break;
        }
      } catch {
        if (!disposed) {
          setFailure(navigator.onLine ? "Server unreachable" : "Offline");
          retry = setTimeout(sync, delay);
          delay = Math.min(delay * 2, 300000);
        }
      } finally {
        running = false;
        if (!disposed) {
          setSyncing(false);
          if (again && !retry) void sync();
          again = false;
        }
      }
    }

    // Edits and the timer respect the wait between retries. Opening the app or reconnecting doesn't,
    // so a phone that comes home syncs right away.
    function automatic() { if (!retry) void sync(); }
    // Returning to the Android app fires visibilitychange but not focus; a PC window can do either or both.
    function opened() { if (!document.hidden && !running) void sync(); }
    function offline() { setFailure("Offline"); }
    run.current = sync;
    onEdit.current = automatic;
    void sync();
    window.addEventListener("focus", opened);
    document.addEventListener("visibilitychange", opened);
    window.addEventListener("online", sync);
    window.addEventListener("offline", offline);
    const interval = setInterval(() => { if (!document.hidden) automatic(); }, 120000);
    return () => {
      disposed = true;
      controller?.abort();
      clearTimeout(retry);
      clearInterval(interval);
      window.removeEventListener("focus", opened);
      document.removeEventListener("visibilitychange", opened);
      window.removeEventListener("online", sync);
      window.removeEventListener("offline", offline);
      run.current = () => {};
      onEdit.current = () => {};
    };
  }, [enabled, address, token, reload, write]);

  useEffect(() => {
    if (!edit) return;
    const timer = setTimeout(() => onEdit.current(), 2000);
    return () => clearTimeout(timer);
  }, [edit]);

  const problem = !address ? "" : rejected ? "Access token rejected" : failure;
  useEffect(() => {
    if (problem || !address) {
      recovering.current = Boolean(problem);
      setAnnouncement(problem);
    }
  }, [problem, address]);
  const count = waiting.length;
  const label = status === "loading" ? "Loading local quests" : status === "blocked" ? "Session only — saving unavailable"
    : !address ? "Saved on this device" : problem || (syncing || !settings.journalId ? "Syncing…" : count
      ? `${count} change${count === 1 ? "" : "s"} waiting` : "Synced");
  return { label, problem, announcement, syncing, syncNow: () => run.current(),
    notice: notices.length === 0 ? "" : notices.length === 1
      ? `Kept the newer version of “${notices[0]}” from another device.`
      : `Kept newer versions of ${notices.length} quests from another device.`,
    dismiss: () => setNotices([]) };
}
