import preset from "./vendor/house-style/knip.json" with { type: "json" };

export default {
  ...preset,
  workspaces: {
    ".": { entry: ["scripts/*.{js,mjs,ts}", "dev/accounts.ts"] },
    web: {
      entry: [
        "e2e/playwright.config.ts",
        "e2e/global-setup.ts",
        "e2e/desk/desk.config.ts",
        "e2e/desk/*.desk.ts",
        "src/*/index.ts",
      ],
    },
  },
};
