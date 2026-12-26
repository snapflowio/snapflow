import { Snapflow } from '@snapflow/sdk';

const PROJECT_NAME = 'shop';
const ENVIRONMENT_NAME = 'production';
const SERVICE_NAME = 'storefront';

const snapflow = new Snapflow();

const storefront = snapflow
	.project(PROJECT_NAME)
	.environment(ENVIRONMENT_NAME)
	.service(SERVICE_NAME);

const { containers } = await storefront.containers.list();
for (const container of containers) {
	console.log(container.name, container.state, container.restarts);
}

const { warnings } = await storefront.compose.converted();
for (const warning of warnings) {
	console.log(`Warning: ${warning}`);
}
