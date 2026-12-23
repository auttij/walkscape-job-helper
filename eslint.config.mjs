// Flat config for ESLint 10, with the same rules as walkscape-map.
// The style rules are deprecated in ESLint core but still work.
import js from "@eslint/js";
import globals from "globals";
import tseslint from "typescript-eslint";

export default tseslint.config(
  {
    // The prototype is replaced ticket by ticket, so it is not linted.
    ignores: ["dist/**", "out/**", "data/**", "prototype/**", "playwright-report/**", "test-results/**"],
  },
  js.configs.recommended,
  tseslint.configs.recommended,
  {
    languageOptions: {
      ecmaVersion: "latest",
      sourceType: "module",
      globals: globals.node,
    },
    rules: {
      indent: ["error", 2, { SwitchCase: 1 }],
      "linebreak-style": ["error", "unix"],
      quotes: ["error", "double", { avoidEscape: true }],
      semi: ["error", "always"],
    },
  },
  {
    // The calculation module uses only its own files. tsconfig.core.json
    // checks that it uses nothing from Node or the DOM.
    files: ["src/core/**"],
    ignores: ["**/*.test.ts"],
    rules: {
      "no-restricted-imports": ["error", { patterns: [{ regex: "^(?!\\./)" }] }],
    },
  },
  {
    // Names from the game data and the export are shown as text, never as HTML.
    files: ["src/page/**"],
    languageOptions: { globals: globals.browser },
    rules: {
      "no-restricted-properties": [
        "error",
        ...["innerHTML", "outerHTML", "insertAdjacentHTML", "setHTMLUnsafe", "write"].map((property) => ({
          property,
          message: "Make elements with h() from dom.ts.",
        })),
      ],
    },
  },
);
