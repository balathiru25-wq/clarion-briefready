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
  globalIgnores([".next/**", "out/**", "build/**", "next-env.d.ts"]),
]);

export default eslintConfig;
