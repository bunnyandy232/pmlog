/**
 * Keep root static entry files in sync with local/ (production SPA).
 * Vercel cleanUrls may serve root files before rewrites.
 */
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const files = [
  "index.html",
  "app.js",
  "app.css",
  "store.js",
  "auth.js",
  "data.js",
  "supabase-client.js",
  "admin-api.js",
  "admin-users.js",
  "audit.js",
  "config.js"
];

for (const name of files) {
  const src = path.join(root, "local", name);
  const dest = path.join(root, name);
  if (!fs.existsSync(src)) continue;
  fs.copyFileSync(src, dest);
  console.log("Synced", name);
}
