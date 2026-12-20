import js from '@eslint/js';
import globals from 'globals';
import reactHooks from 'eslint-plugin-react-hooks';

export default [
  {
    ignores: ['**/node_modules/**', '**/dist/**', '**/coverage/**', '**/.vercel/**'],
  },
  js.configs.recommended,
  {
    files: ['backend/**/*.js', 'scripts/**/*.js', 'eslint.config.js', 'frontend/vite.config.js'],
    languageOptions: {
      globals: globals.node,
    },
  },
  {
    files: ['shared/**/*.js'],
    languageOptions: { globals: { TextEncoder: 'readonly' } },
    rules: { 'no-control-regex': 'off' }, // Intentionally reject control characters in user input.
  },
  {
    files: ['frontend/src/**/*.{js,jsx}'],
    languageOptions: {
      globals: globals.browser,
      parserOptions: {
        ecmaFeatures: { jsx: true },
        sourceType: 'module',
      },
    },
    plugins: {
      'react-hooks': reactHooks,
    },
    rules: {
      'react-hooks/rules-of-hooks': 'error',
      'react-hooks/exhaustive-deps': 'warn',
    },
  },
];
