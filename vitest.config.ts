import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    projects: [
      {
        extends: true,
        test: {
          name: "unit",
          include: ["*/src/**/*.test.{ts,tsx}", "*/test/unit/**/*.test.{ts,tsx}"],
        },
      },
      {
        extends: true,
        test: {
          name: "integration",
          include: ["*/test/integration/**/*.test.{ts,tsx}"],
          fileParallelism: false,
        },
      },
    ],
  },
});
