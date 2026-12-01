import { houseStyle } from "./vendor/house-style/eslint.config.js";

export default [
  ...houseStyle({
    root: import.meta.dirname,
    web: "web/src",
    scripts: ["dev", "scripts"],
    playwright: ["web/e2e/**"],
    assertFunctionNames: ["expect", "expectTypeOf", "fast"],
    typed: {
      project: [
        "jmap/tsconfig.json",
        "jmap/tsconfig.test.json",
        "web/tsconfig.json",
        "web/tsconfig.test.json",
        "dev/tsconfig.json",
        "web/e2e/tsconfig.json",
      ],
    },
    tailwind: { css: "web/src/styles/index.css", order: true },
    defaultExports: ["web/e2e/global-setup.ts"],
    ignores: ["dev-dist/**", "dev/data/**", "web/e2e/screenshots/**", "test-results/**", "playwright-report/**"],
  }),
  {
    files: ["jmap/**/*.ts"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            { group: ["@postern/web", "@postern/web/*"], message: "jmap must not import from web." },
            { group: ["react", "react-dom", "react/*", "react-dom/*"], message: "jmap must not import React." },
            { group: ["**/web", "**/web/*"], message: "jmap must not reach into web." },
          ],
        },
      ],
    },
  },
];
