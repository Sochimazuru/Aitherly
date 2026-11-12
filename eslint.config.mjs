import js from "@eslint/js";
import tseslint from "typescript-eslint";
import globals from "globals";

export default tseslint.config(
  { ignores: ["**/node_modules/**", "**/.next/**", "**/dist/**", "research/**", "architecture/**", ".claude/**", "test-results/**", "playwright-report/**", "**/next-env.d.ts"] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    languageOptions: { globals: { ...globals.node, ...globals.browser } },
    rules: {
      "@typescript-eslint/no-explicit-any": "off",
      "@typescript-eslint/no-unused-vars": ["error", { argsIgnorePattern: "^_", varsIgnorePattern: "^_", caughtErrors: "none" }],
      "no-empty": ["error", { allowEmptyCatch: true }],
      "no-restricted-syntax": ["error", { selector: "CallExpression[callee.name='eval']", message: "eval is not allowed" }],
    },
  },
  {
    files: ["apps/web/**/*.tsx", "apps/web/**/*.ts"],
    rules: { "no-restricted-globals": ["error", { name: "alert", message: "Use inline errors or toasts, never window.alert" }] },
  },
  {
    // The frame runtime is a string of plain JavaScript; it is checked by the design tests.
    files: ["packages/infra/src/render/frame-runtime.ts"],
    rules: { "no-useless-escape": "off" },
  },
);
