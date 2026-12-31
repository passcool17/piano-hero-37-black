// Adaptive spores: fewer in #57's dense passage, unchanged in sparse songs #50–53.
// Usage: node tests/verify-adaptive-spores.mjs <url> [1340x800|1920x1080]
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const url = process.argv[2];
if (!url)
  throw new Error("Usage: node tests/verify-adaptive-spores.mjs <url> [1340x800|1920x1080]");
const r = spawnSync(
  process.execPath,
  [
    fileURLToPath(new URL("./verify-draw-calls.mjs", import.meta.url)),
    url,
    process.argv[3] || "1340x800",
  ],
  { stdio: "inherit", env: { ...process.env, MODE: "adaptive" } }
);
process.exit(r.status ?? 1);
