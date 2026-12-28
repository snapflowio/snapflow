import { Snapflow } from '@snapflow/sdk';

const PROJECT_NAME = 'shop';
const ENVIRONMENT_NAME = 'staging';
const SERVICE_NAME = 'web';
const USERNAME = 'reviewer';

const password = process.env.STAGING_PASSWORD;
if (!password) throw new Error('Set STAGING_PASSWORD first');

const snapflow = new Snapflow();

await snapflow
	.project(PROJECT_NAME)
	.environment(ENVIRONMENT_NAME)
	.service(SERVICE_NAME)
	.basicAuthUsers.create({ username: USERNAME, password });
