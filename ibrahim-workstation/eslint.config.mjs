import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTypescript from "eslint-config-next/typescript";

export default defineConfig([
  ...nextVitals,
  ...nextTypescript,
  { settings: { next: { rootDir: "frontend/" } } },
  { rules: { "@typescript-eslint/no-explicit-any": "error" } },
  {
    files: ["frontend/**/*.{ts,tsx,js,mjs}"],
    rules: {
      "no-restricted-imports": ["error", {
        patterns: [{ group: ["@ibrahim/backend", "@ibrahim/backend/*", "**/backend/**"], message: "Call the NestJS API over HTTP; do not import backend source into Next.js." }],
      }],
    },
  },
  globalIgnores(["**/.next/**", "**/dist/**", "**/node_modules/**", "**/generated/**", "**/next-env.d.ts"]),
]);
