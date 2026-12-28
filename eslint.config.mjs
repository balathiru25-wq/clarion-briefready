import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const keepOut = (group, message) => ({
  "no-restricted-imports": ["error", { patterns: [{ group, message }] }],
});

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Keep the front end and back end apart. They talk only through /api routes.
  {
    files: ["frontend/**"],
    rules: keepOut(["@/backend/*", "**/backend/*"], "The front end must call an /api route instead of importing backend code."),
  },
  {
    files: ["backend/**"],
    rules: keepOut(["@/frontend/*", "**/frontend/*"], "The back end must not import screens."),
  },
  // The workspace came from the AI Studio prototype and resets some local state inside effects.
  // These rules only flag extra renders there.
  {
    files: ["frontend/store/**", "frontend/workspace/**"],
    rules: { "react-hooks/set-state-in-effect": "off", "react-hooks/exhaustive-deps": "off" },
  },
  globalIgnores([".next/**", "out/**", "build/**", "next-env.d.ts"]),
]);

export default eslintConfig;
