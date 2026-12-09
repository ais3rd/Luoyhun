import tseslint from 'typescript-eslint';

export default tseslint.config(
  { ignores: ['node_modules/', 'assets/', 'metro.config.cjs', 'babel.config.cjs'] },
  ...tseslint.configs.recommended,
);
