import js from '@eslint/js';
import { defineConfig } from 'eslint/config';
import globals from 'globals';
import tseslint from 'typescript-eslint';

// Note: eslint-plugin-astro is intentionally not used. Its parser depends on a
// native Rust addon (@astrojs/compiler-rs) that requires AVX, which this
// development machine's CPU does not have. Astro files are still type-checked by
// `astro check`; this config lints the JavaScript/TypeScript sources.
export default defineConfig(
  {
    ignores: ['dist/**', '.astro/**', '.wrangler/**', 'node_modules/**', 'worker-configuration.d.ts'],
  },
  js.configs.recommended,
  tseslint.configs.recommended,
  {
    files: ['**/*.{js,mjs,cjs,ts,mts,cts}'],
    languageOptions: {
      globals: {
        ...globals.browser,
        ...globals.node,
      },
    },
    rules: {
      // Keep server-only imports out of client bundles by requiring `import type`.
      '@typescript-eslint/consistent-type-imports': 'error',
      eqeqeq: ['error', 'always'],
      'no-console': ['warn', { allow: ['warn', 'error'] }],
    },
  },
  {
    // Seed/reset scripts report progress to the terminal by design.
    files: ['scripts/**/*.mjs'],
    rules: {
      'no-console': 'off',
    },
  },
);
