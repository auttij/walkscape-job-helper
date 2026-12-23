import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["src/**/*.test.ts"],
    // There are no tests before ticket 02. Remove this line there.
    passWithNoTests: true,
  },
});
