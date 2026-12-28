import { Snapflow } from '@snapflow/sdk';

const PROJECT_NAME = 'shop';
const SOURCE_ENVIRONMENT_NAME = 'production';
const TARGET_ENVIRONMENT_NAME = 'staging';
const SERVICE_NAME = 'web';

const snapflow = new Snapflow();

const project = snapflow.project(PROJECT_NAME);
const source = project.environment(SOURCE_ENVIRONMENT_NAME);

const { id: sourceEnvironmentId } = await source.get();
const { id: targetEnvironmentId } = await project
	.environment(TARGET_ENVIRONMENT_NAME)
	.get();
const { id: serviceId } = await source.service(SERVICE_NAME).get();

await project.duplicate({
	sourceEnvironmentId,
	targetEnvironmentId,
	name: SERVICE_NAME,
	includeServices: true,
	selectedServices: [{ id: serviceId }],
});
