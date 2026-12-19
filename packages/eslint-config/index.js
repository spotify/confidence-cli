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
      // Bun implements node:fs, node:path and node:os natively and has no API of its own for
      // them. For the rest, use Bun's or the web's version.
      'no-restricted-imports': [
        'error',
        {
          paths: [
            {
              name: 'node:child_process',
              message:
                'Use Bun.spawn / Bun.spawnSync, or spawn / execFile from the core exec module.',
            },
            { name: 'node:http', message: 'Use Bun.serve.' },
            { name: 'node:https', message: 'Use fetch or Bun.serve.' },
            {
              name: 'node:crypto',
              message: 'Use the global crypto (randomUUID, getRandomValues) or Bun.CryptoHasher.',
            },
            { name: 'node:url', message: 'Use import.meta.dir / import.meta.path.' },
            { name: 'node:module', message: 'Use import or require directly.' },
            { name: 'node:process', message: 'Use the process global.' },
            {
              name: 'node:util',
              importNames: ['inspect', 'isDeepStrictEqual', 'promisify'],
              message: 'Use Bun.inspect, Bun.deepEquals, or a promise-based API.',
            },
          ],
        },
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
            "CallExpression[callee.object.name='mock'][callee.property.name='module'][arguments.0.value=/^node:/]",
          message:
            "Don't mock Node built-ins (bun test can't replace them once imported). Mock the repo module that wraps them (e.g. '@exec/exec.js'), or use stubPathCommands / BROWSER=none.",
        },
      ],
    },
  },
);
