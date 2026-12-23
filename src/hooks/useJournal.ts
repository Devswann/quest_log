"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { Quest } from "@/lib/quests";
import { connect, Connection, Database, disconnected, Journal, openJournal, readJournal, saveChanges, withChanges } from "./journal";

export function useJournal() {
  const [journal, setJournal] = useState<Journal>({ quests: [], waiting: [], settings: disconnected });
  const [status, setStatus] = useState<"loading" | "ready" | "blocked">("loading");
  const [edit, setEdit] = useState(0);
  const db = useRef<Database | null>(null);
  const channel = useRef<BroadcastChannel | null>(null);
  const generation = useRef(0);

  const block = useCallback(() => {
    db.current?.close();
    db.current = null;
    setStatus("blocked");
  }, []);

  // Only publish the newest read. A slow reload must not roll back an optimistic edit.
  const reload = useCallback(async () => {
    const current = db.current;
    if (!current) return;
    const version = ++generation.current;
    try {
      const snapshot = await readJournal(current);
      if (current === db.current && version === generation.current) {
        setJournal(snapshot);
        setStatus("ready");
      }
      return snapshot;
    } catch {
      if (current === db.current) block();
    }
  }, [block]);

  useEffect(() => {
    let disposed = false;
    openJournal().then(database => {
      if (disposed) { database.close(); return; }
      db.current = database;
      if (typeof BroadcastChannel !== "undefined") {
        channel.current = new BroadcastChannel("quest-log");
        channel.current.onmessage = reload;
      }
      void reload();
    }).catch(() => { if (!disposed) block(); });
    return () => {
      disposed = true;
      channel.current?.close();
      db.current?.close();
      db.current = null;
    };
  }, [block, reload]);

  const write = useCallback(async <T,>(work: (database: Database) => Promise<T>) => {
    const current = db.current;
    if (!current) return;
    generation.current++;
    try {
      const result = await work(current);
      if (current !== db.current) return;
      if (result !== null) channel.current?.postMessage("reload");
      const snapshot = await reload();
      if (snapshot) return { result, snapshot };
    } catch {
      if (current === db.current) block();
    }
  }, [block, reload]);

  function save(changes: Quest[]) {
    if (!changes.length) return;
    setJournal(previous => ({ ...previous, quests: withChanges(previous.quests, changes) }));
    void write(database => saveChanges(database, changes)).then(saved => {
      if (saved) setEdit(n => n + 1);
    });
  }

  return { ...journal, status, edit, save, reload, write,
    configure: (connection: Connection | null) => write(database => connect(database, connection)),
  };
}
