import js from '@eslint/js';
import globals from 'globals';

export default [
  { ignores: ['node_modules/**', 'dist/**', 'assets/**'] },
  {
    ...js.configs.recommended,
    files: ['src/**/*.js', 'tests/**/*.js', 'eslint.config.js'],
    languageOptions: { ecmaVersion: 'latest', sourceType: 'module' },
    rules: {
      ...js.configs.recommended.rules,
      // Legacy unused bindings remain visible, without removing code in the
      // formatting-only stage. New correctness errors still fail `npm run lint`.
      'no-unused-vars': ['warn', { caughtErrors: 'none' }],
      // Storage/audio access intentionally degrades silently when unavailable.
      'no-empty': ['error', { allowEmptyCatch: true }],
    },
  },
  { files: ['src/**/*.js'], languageOptions: { globals: globals.browser } },
  {
    files: ['tests/**/*.js', 'eslint.config.js'],
    languageOptions: { globals: globals.node },
  },
];
