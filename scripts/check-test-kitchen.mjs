import { createRequire } from "module";
import { register } from "node:module";
import { pathToFileURL } from "url";

// Use tsx loader via dynamic import of built source through tsx spawn alternative:
// Run via: npx tsx scripts/check-test-kitchen.ts
console.log("use check-test-kitchen.ts");
