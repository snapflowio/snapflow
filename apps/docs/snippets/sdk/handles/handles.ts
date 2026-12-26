import { Snapflow } from '@snapflow/sdk';

const PROJECT_NAME = 'shop';
const ENVIRONMENT_NAME = 'production';
const SERVICE_NAME = 'web';
const DOMAIN = 'shop.example.com';
const REQUEST_TIMEOUT_SECONDS = 30;

const snapflow = new Snapflow();

const web = snapflow
	.project(PROJECT_NAME)
	.environment(ENVIRONMENT_NAME)
	.service(SERVICE_NAME);

const { id, status } = await web.get();
console.log(id, status);

await web.domains.create(DOMAIN, {}, { timeout: REQUEST_TIMEOUT_SECONDS });

for await (const deployment of web.deployments.list()) {
	console.log(deployment.id, deployment.status);
}
