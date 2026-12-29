import js from '@eslint/js';
import globals from 'globals';

// TypeScript and Astro files are checked by "npm run check".
export default [
  { ignores: ['**/node_modules/', '**/dist/', '**/.astro/', 'build/', 'coverage/', '.cache/', '.claude/', 'packages/engine/vendor/'] },
  js.configs.recommended,
  { languageOptions: { globals: globals.node } },
  { files: ['packages/engine/**', 'apps/desktop/ui/*.js', 'playground/**', 'tests/e2e/**'], languageOptions: { globals: { ...globals.browser, ...globals.node } } },
  { files: ['**/*.cjs'], languageOptions: { sourceType: 'commonjs', globals: { ...globals.node, ...globals.browser } } },
  { files: ['apps/installer/linux/**'], languageOptions: { globals: { global: 'readonly', TextEncoder: 'readonly' } } },
  { rules: { eqeqeq: 'error', 'prefer-const': ['error', { destructuring: 'all' }], 'no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }] } },
];
