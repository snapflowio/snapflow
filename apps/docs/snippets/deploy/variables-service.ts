import { Snapflow } from '@snapflow/sdk';

const PROJECT_NAME = 'shop';
const ENVIRONMENT_NAME = 'staging';
const SERVICE_NAME = 'api';
const PORT = '3000';
const SUPPORT_EMAIL = '${{project.SUPPORT_EMAIL}}';
const PUBLIC_URL = '${{environment.PUBLIC_URL}}';
const HEALTH_URL = '${{PUBLIC_URL}}/health';

const snapflow = new Snapflow();

const api = snapflow
	.project(PROJECT_NAME)
	.environment(ENVIRONMENT_NAME)
	.service(SERVICE_NAME);

await api.variables.set('PORT', PORT);
await api.variables.set('SUPPORT_EMAIL', SUPPORT_EMAIL);
await api.variables.set('PUBLIC_URL', PUBLIC_URL);
await api.variables.set('HEALTH_URL', HEALTH_URL);

console.log(await api.variables.list());
await api.reload();
