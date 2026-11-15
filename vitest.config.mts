import { defineConfig } from "vitest/config";
import path from "node:path";

export default defineConfig({
  resolve: { alias: { "@": path.resolve(__dirname, "src") } },
  // Next.js keeps JSX as-is ("preserve"); tests need it compiled to React's automatic runtime.
  oxc: { jsx: { runtime: "automatic" } },
  test: {
    environment: "node",                       // logic tests; component tests (*.test.tsx) opt into jsdom per file
    include: ["src/**/*.test.ts", "src/**/*.test.tsx"],
    setupFiles: ["./src/test/setup.ts"],
  },
});
