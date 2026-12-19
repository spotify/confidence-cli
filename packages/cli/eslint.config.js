import base from '@spotify-confidence/eslint-config';

export default [
  ...base,
  { ignores: ['dist/', 'node_modules/'] },
  {
    // npm launchers: plain CommonJS that runs on whatever Node npm uses.
    files: ['npm/**/*.cjs'],
    languageOptions: {
      sourceType: 'commonjs',
      globals: {
        require: 'readonly',
        module: 'writable',
        __dirname: 'readonly',
        process: 'readonly',
        console: 'readonly',
      },
    },
    rules: { '@typescript-eslint/no-require-imports': 'off' },
  },
];
