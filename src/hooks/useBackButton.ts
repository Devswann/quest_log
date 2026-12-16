"use client";

import { useEffect, useRef } from "react";

const KEY = "questLogDepth";
function currentDepth(): number { return window.history.state?.[KEY] ?? 0; }

// Makes the phone's Back button close the screen on top instead of leaving the app.
// `depth` is how many screens are open over the quest list. Each one gets a browser history entry,
// so Back (or a swipe) steps through them; closing a screen with its own button removes its entry.
export function useBackButton(depth: number, onBack: () => void) {
  const entries = useRef<number | null>(null);
  const latestOnBack = useRef(onBack);
  useEffect(() => { latestOnBack.current = onBack; });

  useEffect(() => {
    if (entries.current === null) entries.current = currentDepth(); // Entries left over from before a refresh.
    if (depth < entries.current) window.history.go(depth - entries.current);
    for (let next = entries.current + 1; next <= depth; next += 1) window.history.pushState({ [KEY]: next }, "");
    entries.current = depth;
  }, [depth]);

  useEffect(() => {
    function handleHistoryChange() {
      const target = currentDepth();
      if (entries.current === null || target === entries.current) return;
      // Forward can't reopen a closed screen, so return to where the app is.
      if (target > entries.current) { window.history.go(entries.current - target); return; }
      entries.current = target;
      latestOnBack.current();
    }
    window.addEventListener("popstate", handleHistoryChange);
    return () => window.removeEventListener("popstate", handleHistoryChange);
  }, []);
}
