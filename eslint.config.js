import js from "@eslint/js";
import tseslint from "typescript-eslint";
import eslintConfigPrettier from "eslint-config-prettier";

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
);
