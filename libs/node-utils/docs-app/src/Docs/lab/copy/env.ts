import type { FetchDemoCopy } from '@osw/lab/page';

const validate = (body: Record<string, string>) => ({ method: 'POST' as const, path: 'validate', body });

export const ENV_COPY: FetchDemoCopy = {
	title: 'An environment, validated',
	code: `const validateEnv = defineEnv({
  required: ['JWT_SECRET', 'DB_HOST'],
  production: {
    required: ['TOKEN_ENCRYPTION_KEY'],
    secrets: { JWT_SECRET: { minLength: 32, placeholders: ['change-me-in-production'] } },
  },
  fields: {
    PORT: EnvField.number(3000),
    DB_SSL: EnvField.boolean(false),
    CORS_ORIGIN: EnvField.list(),
    TRUST_PROXY: parseTrustProxy,
  },
});

// POST validate: the request body is the environment
validateEnv(await request.json()); // 200 with the typed env, 400 with error.problems`,
	cases: [
		{
			label: 'A development environment',
			detail: 'typed fields, PORT and DB_SSL from their fallbacks',
			request: validate({ JWT_SECRET: 'dev-secret', DB_HOST: 'localhost', CORS_ORIGIN: 'https://a.example.com, https://b.example.com', TRUST_PROXY: '1' }),
		},
		{
			label: 'Every problem at once',
			detail: 'DB_HOST blank, PORT not a number, DB_SSL not a boolean',
			request: validate({ JWT_SECRET: 'dev-secret', DB_HOST: '  ', PORT: 'eighty', DB_SSL: 'maybe' }),
		},
		{
			label: 'Production with a placeholder secret',
			detail: 'NODE_ENV=production, no TOKEN_ENCRYPTION_KEY',
			request: validate({ NODE_ENV: 'production', JWT_SECRET: 'change-me-in-production', DB_HOST: 'db.internal' }),
		},
		{
			label: 'Production, ready',
			detail: 'a long secret and the encryption key',
			request: validate({
				NODE_ENV: 'production',
				JWT_SECRET: 'k3Jv9QeR1tYw8ZpL2mXc7NbH4sGd6FaU',
				DB_HOST: 'db.internal',
				TOKEN_ENCRYPTION_KEY: 'base64url-key',
				TRUST_PROXY: 'loopback, uniquelocal',
				DB_SSL: 'TRUE',
			}),
		},
	],
};
