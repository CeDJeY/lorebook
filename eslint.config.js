const { FlatCompat } = require('@eslint/eslintrc');
const js = require('@eslint/js');
const typescriptEslint = require('@typescript-eslint/eslint-plugin');
const typescriptParser = require('@typescript-eslint/parser');
const stylisticTs = require('@stylistic/eslint-plugin-ts');
const jestPlugin = require('eslint-plugin-jest');
const prettierConfig = require('eslint-config-prettier');
const prettierPlugin = require('eslint-plugin-prettier');

const compat = new FlatCompat({
  baseDirectory: __dirname,
  recommendedConfig: js.configs.recommended,
});

module.exports = [
  {
    ignores: ['*.config.js', 'jest.config.js', 'webpack.config.js', 'dist/**', 'node_modules/**'],
  },

  {
    files: ['**/*.ts'],
    languageOptions: {
      parser: typescriptParser,
      parserOptions: {
        project: ['./tsconfig.json', './tsconfig.spec.json'],
        sourceType: 'module',
      },
    },
    plugins: {
      '@typescript-eslint': typescriptEslint,
      '@stylistic/ts': stylisticTs,
      jest: jestPlugin,
      prettier: prettierPlugin,
    },
  },

  ...compat.extends('airbnb-base'),
  ...compat.extends('airbnb-typescript/base'),
  ...compat.extends('plugin:jest/recommended'),
  ...compat.extends('plugin:@typescript-eslint/recommended'),
  ...compat.extends('plugin:@typescript-eslint/recommended-requiring-type-checking'),
  prettierConfig,

  {
    files: ['**/*.ts'],
    rules: {
      'class-methods-use-this': 'off',
      'max-classes-per-file': 'off',
      'consistent-return': 'off',
      'max-len': 'off',
      'prettier/prettier': 'error',
      'no-await-in-loop': 'off',
      'no-continue': 'off',
      'no-restricted-syntax': ['error', 'ForInStatement', 'LabeledStatement', 'WithStatement'],
      'no-void': ['error', { allowAsStatement: true }],
      'object-curly-newline': 'off',
      'lines-between-class-members': ['error', 'always', { exceptAfterSingleLine: true }],
      'import/prefer-default-export': 'off',
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
    },
  },
];
