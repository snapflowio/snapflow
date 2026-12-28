import { Snapflow } from '@snapflow/sdk';

const PROJECT_NAME = 'shop';
const SOURCE_ENVIRONMENT_NAME = 'staging';
const TARGET_ENVIRONMENT_NAME = 'production';
const SERVICE_NAME = 'worker';

const snapflow = new Snapflow();

const project = snapflow.project(PROJECT_NAME);
const { id: environmentId } = await project
	.environment(TARGET_ENVIRONMENT_NAME)
	.get();

const moved = await project
	.environment(SOURCE_ENVIRONMENT_NAME)
	.service(SERVICE_NAME)
	.move({ environmentId });

console.log(moved.environmentId === environmentId);
