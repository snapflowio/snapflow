import { Snapflow } from '@snapflow/sdk';

const PROJECT_NAME = 'shop';
const ENVIRONMENT_NAME = 'production';
const SERVICE_NAME = 'storefront';
const COMPOSE_SERVICE = 'web';
const CONTAINER_PORT = 80;

const snapflow = new Snapflow();

const storefront = snapflow
	.project(PROJECT_NAME)
	.environment(ENVIRONMENT_NAME)
	.service(SERVICE_NAME);

const { host } = await storefront.domains.generate();
await storefront.domains.create(host, {
	port: CONTAINER_PORT,
	serviceName: COMPOSE_SERVICE,
});
console.log(`https://${host}`);
