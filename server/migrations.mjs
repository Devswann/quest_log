import { readdirSync, readFileSync } from "node:fs";

export function readMigrations() {
  const directory = new URL("./migrations/", import.meta.url);
  return readdirSync(directory)
    .filter(name => /^\d+_.*\.sql$/.test(name))
    .sort((a, b) => parseInt(a) - parseInt(b))
    .map(name => ({ name, sql: readFileSync(new URL(name, directory), "utf8") }));
}
