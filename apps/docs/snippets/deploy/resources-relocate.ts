import { Snapflow } from '@snapflow/sdk';

const PROJECT_NAME = 'shop';
const ENVIRONMENT_NAME = 'staging';

const snapflow = new Snapflow();

await snapflow
	.project(PROJECT_NAME)
	.environment(ENVIRONMENT_NAME)
	.relocate({ machineId: null });
