import { createHash, timingSafeEqual } from "node:crypto";
import { openAsBlob } from "node:fs";
import { readFile, stat } from "node:fs/promises";
import { dirname, join } from "node:path";
import type { DatabaseSync } from "node:sqlite";
import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { cors } from "hono/cors";
import { addedOrder, decodeQuests, encodeQuests, type Quest } from "@/lib/quests";
import pkg from "../package.json";
import { decodeUpdate } from "@/lib/updates";
import { databasePath, readQuests, sync } from "./db";

function digest(value: string) {
  return createHash("sha256").update(value).digest();
}

export function createApp(db: DatabaseSync, token: string) {
  if (!token.trim()) throw new Error("Set QUEST_LOG_TOKEN before starting the server");
  const expected = digest("Bearer " + token);
  const app = new Hono();
  const origins = process.env.QUEST_LOG_CORS_ORIGINS ?? "https://localhost,http://localhost";
  app.use("/api/v1/*", cors({
    origin: origins.split(",").map(origin => origin.trim()).filter(Boolean),
    allowHeaders: ["Authorization", "Content-Type"],
    allowMethods: ["GET", "POST"],
  }));
  app.get("/api/v1/health", c => c.json({ ok: true, version: pkg.version }));
  const updates = join(dirname(databasePath), "updates");
  // Only the published manifest selects a file. Neither route accepts a path from the client.
  app.on("GET", ["/api/v1/update", "/api/v1/update.apk"], async c => {
    c.header("Cache-Control", "no-store");
    try {
      const details = decodeUpdate(JSON.parse(await readFile(join(updates, "update.json"), "utf8")));
      if (!details) return c.notFound();
      const path = join(updates, details.version + ".apk");
      const info = await stat(path);
      if (!info.isFile() || !info.size) return c.notFound();
      if (c.req.path === "/api/v1/update") return c.json({ version: details.version });
      const file = await openAsBlob(path);
      return c.body(file.stream(), 200, {
        "Content-Type": "application/vnd.android.package-archive",
        "Content-Length": String(info.size),
      });
    } catch {
      return c.notFound();
    }
  });
  app.use("/api/v1/*", async (c, next) => {
    // Hash both values so the constant-time comparison always has equal-length inputs.
    if (!timingSafeEqual(expected, digest(c.req.header("Authorization") ?? ""))) {
      return c.json({ error: "Unauthorized" }, 401);
    }
    await next();
  });
  app.post("/api/v1/sync", bodyLimit({ maxSize: 5 * 1024 * 1024 }), async c => {
    let changes: Quest[];
    let since: number;
    try {
      const body = await c.req.json();
      if (!body || typeof body !== "object"
        || !("since" in body) || typeof body.since !== "number" || !Number.isSafeInteger(body.since) || body.since < 0
        || !("changes" in body) || !Array.isArray(body.changes)) {
        return c.json({ error: "Expected a nonnegative revision and a changes array" }, 400);
      }
      since = body.since;
      changes = decodeQuests(JSON.stringify({ version: 1, quests: body.changes }));
    } catch {
      return c.json({ error: "Invalid JSON or quest data" }, 400);
    }
    return c.json(sync(db, since, changes));
  });
  app.get("/api/v1/export", c => c.body(encodeQuests(readQuests(db).sort(addedOrder)), 200, {
    "Content-Type": "application/json; charset=UTF-8",
  }));
  return app;
}
