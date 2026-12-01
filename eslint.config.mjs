// @ts-check
import eslint from '@eslint/js';
import prettier from 'eslint-config-prettier';
import reactHooks from 'eslint-plugin-react-hooks';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  {
    // The provided source and mock LLM are kept without changes, so the linter does not read them.
    ignores: [
      '**/node_modules/**',
      '**/dist/**',
      '**/coverage/**',
      'listing-source/**',
      'mock-llm/**',
    ],
  },
  eslint.configs.recommended,
  {
    files: ['**/*.ts', '**/*.tsx'],
    extends: [tseslint.configs.strictTypeChecked, tseslint.configs.stylisticTypeChecked],
    languageOptions: {
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
    },
    rules: {
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/consistent-type-assertions': ['error', { assertionStyle: 'never' }],
      '@typescript-eslint/explicit-function-return-type': ['error', { allowExpressions: true }],
      // NestJS modules are classes that have decorators and no members.
      '@typescript-eslint/no-extraneous-class': ['error', { allowWithDecorator: true }],
      '@typescript-eslint/restrict-template-expressions': ['error', { allowNumber: true }],
    },
  },
  // The four layers of the backend (plan section 2.2). Each block has the imports that the
  // layer cannot use. Two kinds of file are not in a block:
  // - `backend/src/main.ts` and `backend/src/app.module.ts`. They are outside the layer folders,
  //   and they put the modules of all layers together.
  // - Integration tests (`*.int-spec.ts`). They start the full application.
  ...[
    {
      layer: 'domain',
      forbiddenLayers: ['app', 'infra', 'api'],
      forbiddenPackages: ['@nestjs/*', 'knex', 'pg', 'zod'],
    },
    { layer: 'app', forbiddenLayers: ['api'], forbiddenPackages: [] },
    { layer: 'infra', forbiddenLayers: ['app', 'api'], forbiddenPackages: [] },
    { layer: 'api', forbiddenLayers: ['infra'], forbiddenPackages: [] },
  ].map(({ layer, forbiddenLayers, forbiddenPackages }) => ({
    files: [`backend/src/${layer}/**/*.ts`],
    ignores: ['**/*.int-spec.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            ...forbiddenLayers.map((forbidden) => ({
              regex: `^(\\.\\.?/)+(.*/)?${forbidden}(/|$)`,
              message: `The ${layer} layer cannot import from the ${forbidden} layer (plan section 2.2).`,
            })),
            ...(forbiddenPackages.length > 0
              ? [
                  {
                    group: forbiddenPackages,
                    message: `The ${layer} layer has no framework, database or network code (plan section 2.2).`,
                  },
                ]
              : []),
          ],
        },
      ],
    },
  })),
  // The frontend (plan section 2.3): the rules of React hooks.
  {
    files: ['frontend/**/*.ts', 'frontend/**/*.tsx'],
    extends: [reactHooks.configs.flat.recommended],
  },
  prettier,
);
