import { ApiReplies, type ApiRoutes } from '@osw/lab/server';
import { defineEnv } from '@telperion/node-utils/env/define-env';
import { EnvField } from '@telperion/node-utils/env/env-field';
import type { EnvValidationError } from '@telperion/node-utils/env/env-validation-error';
import { parseTrustProxy } from '@telperion/node-utils/env/parse-trust-proxy';

/** The environment guide's demo: the request body is the environment, the answer what the validator made of it */
export class EnvDemo {
	static readonly #validateEnv = defineEnv({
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

	static readonly routes: ApiRoutes = {
		'POST validate': (request) =>
			request
				.json()
				.then(EnvDemo.#validateEnv)
				.then(
					(env) => ApiReplies.json(200, env),
					(error: EnvValidationError) => ApiReplies.json(400, { error: error.name, problems: error.problems }),
				),
	};
}
