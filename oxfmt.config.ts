import { defineConfig } from "oxfmt";

export default defineConfig({
  ignorePatterns: ["pnpm-lock.yaml"],
  sortImports: {
    groups: ["builtin", "external", "internal", ["parent", "sibling"], "type", "index"],
    newlinesBetween: true,
    ignoreCase: false,
    order: "asc",
  },
});
