import obsidianmd from "eslint-plugin-obsidianmd";
import globals from "globals";
import { defineConfig, globalIgnores } from "eslint/config";

export default defineConfig(
  globalIgnores(["node_modules", "main.js", "*.config.*", "e2e", "scripts", "package.json", "package-lock.json", "versions.json"]),
  {
    languageOptions: {
      globals: { ...globals.browser },
      parserOptions: {
        projectService: { allowDefaultProject: ["manifest.json"] },
        tsconfigRootDir: import.meta.dirname,
        extraFileExtensions: [".json"],
      },
    },
  },
  ...obsidianmd.configs.recommended,
  // Only a warning by default, but a release needs these fields. The id can never change later.
  { files: ["manifest.json"], rules: { "obsidianmd/validate-manifest": ["error", { checkId: true }] } },
);
