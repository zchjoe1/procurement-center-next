import { fixupConfigRules } from "@eslint/compat"
import { defineConfig, globalIgnores } from "eslint/config"
import nextVitals from "eslint-config-next/core-web-vitals"
import nextTs from "eslint-config-next/typescript"

const eslintConfig = defineConfig([
  // eslint-plugin-react, eslint-plugin-import and eslint-plugin-jsx-a11y come
  // in through eslint-config-next and all three still declare eslint <=9 as
  // their peer. eslint-plugin-react (and eslint-plugin-import, in rules this
  // config does not enable) calls context methods ESLint 10 removed:
  // unwrapped, lint crashes with "contextOrFilename.getFilename is not a
  // function". fixupConfigRules adds those methods back for their rules.
  // Unwrap once all three support ESLint 10 natively, and drop the
  // peerDependencyRules block in pnpm-workspace.yaml at the same time.
  ...fixupConfigRules([...nextVitals, ...nextTs]),
  {
    rules: {
      // Intentionally unused bindings are prefixed with _ project-wide.
      "@typescript-eslint/no-unused-vars": [
        "warn",
        {
          argsIgnorePattern: "^_",
          varsIgnorePattern: "^_",
          caughtErrorsIgnorePattern: "^_",
        },
      ],
      // The React Compiler reports react-hook-form and TanStack as
      // "incompatible". It just skips optimizing those components, which is
      // expected rather than a defect, and the warning is noise on every build.
      "react-hooks/incompatible-library": "off",
    },
  },
  globalIgnores([
    // Default ignores of eslint-config-next.
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    "coverage/**",
    // CLI-owned code. `components/ui` (shadcn primitives) and `components/reui`
    // (ReUI primitives: frame, data-grid, kanban, ...) are written by
    // `shadcn add` and overwritten by the next install, so a lint fix applied
    // there has to be reapplied every time. They are ignored outright rather
    // than exempted rule by rule: an exemption list drifts, an ignore does not.
    "components/ui/**",
    "components/reui/**",
    // Staging examples (non-production). `components/blocks/**` holds active
    // production components and is linted with the rest of the app.
    "components/examples/**",
    // Third-party minified artefacts copied into `public/` (pdfjs worker and
    // similar). They are generated upstream, never edited here, and scanning
    // one of them produced five `no-this-alias` errors plus ~1.6k warnings
    // about code nobody in this repo wrote.
    "public/**/*.min.*",
    "public/**/*.worker.*",
  ]),
])

export default eslintConfig
