import { Snapflow } from '@snapflow/sdk';

const PROJECT_NAME = 'shop';
const ENVIRONMENT_NAME = 'production';
const DATABASE_NAME = 'db';
const APPLICATION_NAME = 'api';
const VARIABLE_NAME = 'DATABASE_URL';

const snapflow = new Snapflow();

const environment = snapflow
	.project(PROJECT_NAME)
	.environment(ENVIRONMENT_NAME);

const { internal } = await environment
	.service(DATABASE_NAME)
	.database.credentials();

const api = environment.service(APPLICATION_NAME);
await api.variables.set(VARIABLE_NAME, internal.url);
await api.reload();
