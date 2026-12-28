import { Snapflow } from '@snapflow/sdk';

const PROJECT_NAME = 'shop';
const ENVIRONMENT_NAME = 'production';
const SERVICE_NAME = 'web';

const snapflow = new Snapflow();

const { runtimeState, stateReason } = await snapflow
	.project(PROJECT_NAME)
	.environment(ENVIRONMENT_NAME)
	.service(SERVICE_NAME)
	.get();

console.log(runtimeState, stateReason);
