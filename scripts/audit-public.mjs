import { readFile, readdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const skip = new Set([".git", "node_modules", ".artifacts", "_site", "_rtd_site"]);

const signatures = [
  /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/,
  /\bGOCSPX-[A-Za-z0-9_-]{10,}\b/,
  /\bgh[pousr]_[A-Za-z0-9]{25,}\b/,
  /\bnpm_[A-Za-z0-9]{25,}\b/,
  /\bAKIA[0-9A-Z]{16}\b/,
  /\bsk-[A-Za-z0-9_-]{24,}\b/,
  /[A-Z]:[\\/]Users[\\/]/i,
];

const failures = [];
let filesReviewed = 0;

async function scan(dir) {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    if (skip.has(entry.name)) continue;
    const full = path.join(dir, entry.name);
    const rel = path.relative(root, full);
    if (entry.isDirectory()) {
      await scan(full);
    } else if (entry.isFile()) {
      filesReviewed += 1;
      if (/^\.env(?:\.|$)|^\.npmrc$|credentials|\.pem$/i.test(entry.name)) {
        failures.push(rel);
      }
      if (/\.(png|jpg|jpeg|webp|mp4|mp3|wav)$/i.test(entry.name)) continue;
      const text = await readFile(full, "utf8");
      if (signatures.some((re) => re.test(text))) {
        failures.push(rel);
      }
    }
  }
}

await scan(root);

if (failures.length > 0) {
  console.error(JSON.stringify({ status: "failed", files: [...new Set(failures)] }));
  process.exitCode = 1;
} else {
  console.log(
    JSON.stringify({
      status: "passed",
      filesReviewed,
      note: "Common credential signatures and personal paths checked.",
    }),
  );
}
