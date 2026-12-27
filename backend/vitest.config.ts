import { defineConfig } from "vitest/config";

// The *.test.cjs files (property module) run with "node --test". See the "test" script.
export default defineConfig({
    test: { include: ["tests/**/*.test.ts"] },
});
