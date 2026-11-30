import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";

export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
    },
  },
  test: {
    environment: "node",
    include: ["src/**/*.test.{ts,tsx}"],
    // Coverage is opt-in via `npm run test:coverage` so the fast CI gate
    // (`npm test`) stays unchanged.
    coverage: {
      provider: "v8",
      reporter: ["text-summary", "html", "json-summary"],
      reportsDirectory: "coverage",
      include: ["src/lib/**/*.ts", "src/services/**/*.ts"],
      exclude: ["**/*.test.ts", "**/*.test.tsx"],
      // A modest floor that prevents silent erosion. Raise it as coverage grows.
      thresholds: {
        statements: 50,
        branches: 45,
        functions: 55,
        lines: 50,
      },
    },
  },
});
