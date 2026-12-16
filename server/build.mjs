import { build } from "esbuild";
import { readMigrations } from "./migrations.mjs";

await build({
  entryPoints: ["server/index.ts"],
  bundle: true,
  platform: "node",
  target: "node24",
  format: "esm",
  outfile: "dist/server.mjs",
  define: { BUNDLED_MIGRATIONS: JSON.stringify(readMigrations()) },
});
