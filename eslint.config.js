import js from '@eslint/js';
import prettier from 'eslint-config-prettier';
import reactHooks from 'eslint-plugin-react-hooks';
import reactRefresh from 'eslint-plugin-react-refresh';
import globals from 'globals';
import tseslint from 'typescript-eslint';

const FRAMEWORK_IMPORTS = ['react', 'react-dom', '@reduxjs/toolkit', 'react-redux', 'axios'];

export default tseslint.config(
  { ignores: ['dist', 'coverage', 'node_modules'] },
  {
    files: ['**/*.{ts,tsx}'],
    extends: [js.configs.recommended, ...tseslint.configs.recommended],
    languageOptions: {
      ecmaVersion: 2023,
      globals: globals.browser,
    },
    plugins: {
      'react-hooks': reactHooks,
      'react-refresh': reactRefresh,
    },
    rules: {
      ...reactHooks.configs.recommended.rules,
      'react-refresh/only-export-components': [
        'warn',
        { allowConstantExport: true, allowExportNames: ['useDependencies', 'appRoutes'] },
      ],
      '@typescript-eslint/consistent-type-imports': 'error',
    },
  },
  // Layer rules: domain and application stay framework-free.
  {
    files: ['src/domain/**/*.{ts,tsx}', 'src/application/**/*.{ts,tsx}'],
    ignores: ['**/*.test.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: FRAMEWORK_IMPORTS.map((name) => ({
            name,
            message: 'domain/application must not depend on frameworks.',
          })),
          patterns: [
            {
              group: [
                '@infrastructure/*',
                '@presentation/*',
                '**/infrastructure/**',
                '**/presentation/**',
              ],
              message: 'domain/application must not depend on outer layers.',
            },
          ],
        },
      ],
    },
  },
  // Layer rules: presentation only uses infrastructure types (RootState, Container), never values.
  {
    files: ['src/presentation/**/*.{ts,tsx}'],
    ignores: ['**/*.test.{ts,tsx}'],
    rules: {
      '@typescript-eslint/no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['@infrastructure/*', '**/infrastructure/**'],
              allowTypeImports: true,
              message: 'presentation must not import infrastructure values. Use the DI container.',
            },
          ],
        },
      ],
    },
  },
  {
    files: ['**/*.test.{ts,tsx}', 'src/test/**/*.{ts,tsx}', 'jest.config.ts'],
    languageOptions: {
      globals: { ...globals.jest, ...globals.node },
    },
  },
  {
    files: ['*.config.{js,ts}'],
    languageOptions: { globals: globals.node },
  },
  prettier,
);
