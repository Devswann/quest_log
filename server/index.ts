import { serve } from "@hono/node-server";
import { serveStatic } from "@hono/node-server/serve-static";
import { createApp } from "./app";
import { backup, databasePath, openDatabase } from "./db";

if (process.argv[2] === "backup") {
  backup(databasePath);
} else {
  const token = process.env.QUEST_LOG_TOKEN;
  if (!token?.trim()) throw new Error("Set QUEST_LOG_TOKEN before starting the server");
  const app = createApp(openDatabase(), token);
  app.all("/api/*", c => c.notFound());
  app.use("*", serveStatic({ root: "./out" }));
  // QUEST_LOG_HOST=127.0.0.1 keeps a local test server off the network (the phone UI tests use it).
  serve({ fetch: app.fetch, hostname: process.env.QUEST_LOG_HOST || "0.0.0.0", port: Number(process.env.PORT || 1337) },
    info => console.log("Quest Log listening on port", info.port));
}
