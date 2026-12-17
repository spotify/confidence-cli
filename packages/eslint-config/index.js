import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import prettier from 'eslint-config-prettier';

export default tseslint.config(
  js.configs.recommended,
  ...tseslint.configs.recommended,
  prettier,
  {
    rules: {
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_' },
      ],
    },
  },
  {
    files: ['**/__tests__/**/*.{ts,tsx}', '**/*.test.{ts,tsx}'],
    rules: {
      'no-restricted-syntax': [
        'error',
        {
          // bun test can't swap a Node built-in for modules that already imported it, so the
          // real one runs: a mocked child_process once opened a real browser sign-in.
          selector:
            "CallExpression[callee.object.name='vi'][callee.property.name='mock'][arguments.0.value=/^node:/]",
          message:
            "Don't mock Node built-ins (bun test can't replace them once imported). Mock the repo module that wraps them (e.g. '@exec/exec.js'), or use stubPathCommands / BROWSER=none.",
        },
      ],
    },
  },
);
