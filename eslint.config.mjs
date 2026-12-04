import js from '@eslint/js';
import prettier from 'eslint-config-prettier';
import reactHooks from 'eslint-plugin-react-hooks';
import globals from 'globals';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  { ignores: ['**/dist/**', '**/coverage/**', '**/.expo/**', '**/.turbo/**', '**/*.d.ts'] },
  js.configs.recommended,
  tseslint.configs.recommended,
  {
    languageOptions: { globals: { ...globals.node, ...globals.browser } },
    rules: {
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_', caughtErrors: 'none', ignoreRestSiblings: true }],
    },
  },
  {
    files: ['apps/app/**/*.{ts,tsx}', 'packages/{ui,motion}/**/*.{ts,tsx}'],
    plugins: { 'react-hooks': reactHooks },
    // The React Compiler rules in v7 flag Reanimated's shared-value writes, which are intended; keep the two classic rules.
    rules: { 'react-hooks/rules-of-hooks': 'error', 'react-hooks/exhaustive-deps': 'warn' },
  },
  {
    // Metro bundles assets through require().
    files: ['**/*.{js,cjs}', 'apps/app/src/theme/fonts.ts'],
    rules: { '@typescript-eslint/no-require-imports': 'off' },
  },
  {
    // Analytics is the app's only use of the network, and goes through track() from @rahasya/analytics.
    ignores: ['packages/analytics/**'],
    rules: {
      'no-restricted-imports': ['error', { paths: [{ name: 'mixpanel-react-native', message: 'Call track() from @rahasya/analytics.' }] }],
      'no-restricted-globals': [
        'error',
        ...['fetch', 'XMLHttpRequest', 'WebSocket', 'EventSource'].map((name) => ({ name, message: 'Only @rahasya/analytics may use the network.' })),
      ],
      'no-restricted-properties': [
        'error',
        ...['globalThis', 'window', 'global', 'self'].map((object) => ({ object, property: 'fetch', message: 'Only @rahasya/analytics may use the network.' })),
      ],
    },
  },
  {
    files: ['**/__tests__/**', '**/*.test.{ts,tsx}', '**/jest.setup.ts'],
    languageOptions: { globals: globals.jest },
    rules: { '@typescript-eslint/no-require-imports': 'off' },
  },
  prettier,
);
