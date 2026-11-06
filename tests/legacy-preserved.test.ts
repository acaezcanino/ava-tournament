import { existsSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// Preserved prototypes must not be deleted accidentally.
describe("legacy prototypes are preserved", () => {
  for (const file of [
    "legacy/swiss-prototype/swiss.js",
    "legacy/vite-supabase-prototype/supabase/schema.sql",
  ]) {
    it(`${file} exists`, () => {
      expect(existsSync(join(process.cwd(), file))).toBe(true);
    });
  }
});
