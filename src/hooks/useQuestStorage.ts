"use client";

import { useEffect, useState } from "react";
import { decodeQuests, encodeQuests, Quest, starterQuests, STORAGE_KEY } from "@/lib/quests";

export type StorageStatus = "loading" | "ready" | "blocked";

// localStorage is the saved copy; React state is the working copy.
// Reads happen after mounting. Writes stay disabled until a read succeeds,
// and any read or write failure blocks writes for the rest of the session.
export function useQuestStorage() {
  const [quests, setQuests] = useState<Quest[]>([]);
  const [status, setStatus] = useState<StorageStatus>("loading");
  const [message, setMessage] = useState("");

  useEffect(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      setQuests(saved === null ? starterQuests : decodeQuests(saved));
      setStatus("ready");
    } catch {
      setStatus("blocked");
      setMessage("Saved quests could not be read. Existing storage has been left untouched. Changes in this session will not be saved. Check browser storage permissions or back up the stored data before resetting it.");
    }
  }, []);

  useEffect(() => {
    if (status !== "ready") return;
    try { localStorage.setItem(STORAGE_KEY, encodeQuests(quests)); }
    catch { setStatus("blocked"); setMessage("Your browser could not save these quests. Changes remain available in this session, but may be lost on refresh. Check browser storage permissions and available space."); }
  }, [quests, status]);

  return { quests, setQuests, status, message };
}
