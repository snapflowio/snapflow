import { ContainerState, Snapflow } from '@snapflow/sdk';

const PROJECT_NAME = 'shop';
const ENVIRONMENT_NAME = 'production';
const SERVICE_NAME = 'storefront';
const CONTAINER_NAME = 'cache';

const snapflow = new Snapflow();

const storefront = snapflow
	.project(PROJECT_NAME)
	.environment(ENVIRONMENT_NAME)
	.service(SERVICE_NAME);

const { containers } = await storefront.containers.list();
const cache = containers.find(
	({ name, state }) =>
		name === CONTAINER_NAME && state === ContainerState.Running
);
if (!cache) throw new Error(`No running ${CONTAINER_NAME} container`);

await storefront
	.container(CONTAINER_NAME)
	.restart({ workloadId: cache.workloadId });
