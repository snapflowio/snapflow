import { Snapflow } from '@snapflow/sdk';

const PROJECT_NAME = 'shop';
const ENVIRONMENT_NAME = 'staging';

const snapflow = new Snapflow();

const staging = snapflow.project(PROJECT_NAME).environment(ENVIRONMENT_NAME);

const serviceIds: string[] = [];
for await (const { id } of staging.services.list()) {
	serviceIds.push(id);
}

const { results } = await staging.services.stop(serviceIds);
for (const { serviceId, error } of results) {
	console.log(serviceId, error?.message ?? 'stopped');
}
