/// <reference types="vitest/globals" />

// `globals: true` in vitest.config.ts puts describe/it/expect in scope at
// runtime. This reference is what puts them in scope for tsc, without adding a
// `types` array to tsconfig.json. Since TypeScript 6 the default `types` is [],
// so no @types package is picked up automatically: @types/node and
// @types/react come in through Next's own type references, not discovery.
