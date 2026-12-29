import js from "@eslint/js";
import { defineConfig, globalIgnores } from "eslint/config";
import globals from "globals";
import tseslint from "typescript-eslint";

export default defineConfig([
  globalIgnores([".wrangler/**", "worker-configuration.d.ts", "test-results/**", "playwright-report/**"]),
  js.configs.recommended,
  { files: ["**/*.ts"], extends: [tseslint.configs.recommended] },
  { files: ["public/**/*.js"], languageOptions: { globals: globals.browser } },
  {
    // Messages from the server are checked by the assertions, not by types.
    files: ["test/**", "e2e/**"],
    rules: { "@typescript-eslint/no-explicit-any": "off" },
  },
]);
