import js from "@eslint/js";
import tseslint from "typescript-eslint";
import eslintConfigPrettier from "eslint-config-prettier";

/** Forbids every import path matching `regex`, static or dynamic. */
function importsOnly(regex, message) {
  const inSelector = regex.replaceAll("/", "\\/");
  return {
    "no-restricted-imports": ["error", { patterns: [{ regex, message }] }],
    "no-restricted-syntax": [
      "error",
      {
        selector: `ImportExpression > Literal[value=/${inSelector}/]`,
        message,
      },
    ],
  };
}

export default tseslint.config(
  {
    ignores: [
      ".claude/worktrees/**",
      "dist/**",
      "src-tauri/target/**",
      "src-tauri/gen/**",
      "scratch/**",
      "scratch_*.mjs",
      "logs.txt",
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  eslintConfigPrettier,
  // packages/smash-analysis is a self-contained library: it imports only
  // itself and the replay parser.
  {
    files: ["packages/smash-analysis/src/**/*.ts"],
    ignores: ["**/*.test.ts"],
    rules: importsOnly(
      "^(?!\\./(?!.*\\.\\./)|@hopskipnfall/rmgr$)",
      "The analysis library may import only itself and @hopskipnfall/rmgr.",
    ),
  },
  {
    files: ["packages/smash-analysis/src/**/*.test.ts"],
    rules: importsOnly(
      "^(?!\\./(?!.*\\.\\./)|@hopskipnfall/rmgr$|vitest$|node:)",
      "Library tests may import only the library, the parser, vitest and node.",
    ),
  },
  // Everything else goes through the library's index.
  {
    files: ["src/**/*.ts", "scripts/**/*.ts"],
    rules: importsOnly(
      "smash-analysis/(?!src/index(\\.js)?$)",
      "Import the analysis library from its src/index.js.",
    ),
  },
);
