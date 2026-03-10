import { eslintBaseConfig } from '@repo/eslint-config';
import ts from 'typescript-eslint';

export default ts.config(...eslintBaseConfig({ isWeb: false }), {
	ignores: ['eslint.config.mjs', '.prettierrc.mjs'],
	rules: {
		'no-case-declarations': 'off'
	}
});
