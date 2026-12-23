"use client";

import { useEffect, useState } from "react";
import { localDate } from "@/lib/dates";

// The browser's local date as YYYY-MM-DD. Empty until mounted, then refreshed every 30 seconds and when the app is
// opened again (Android fires visibilitychange but not focus).
export function useToday() {
  const [today, setToday] = useState("");
  useEffect(() => {
    const updateDay = () => setToday(localDate());
    updateDay();
    const timer = setInterval(updateDay, 30000);
    window.addEventListener("focus", updateDay);
    document.addEventListener("visibilitychange", updateDay);
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", updateDay);
      document.removeEventListener("visibilitychange", updateDay);
    };
  }, []);
  return today;
}
