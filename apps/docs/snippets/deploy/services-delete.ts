import { Snapflow } from '@snapflow/sdk';

const PROJECT_NAME = 'shop';
const ENVIRONMENT_NAME = 'staging';
const SERVICE_NAME = 'worker';
const DELETE_VOLUMES = 'true';

const snapflow = new Snapflow();

await snapflow
	.project(PROJECT_NAME)
	.environment(ENVIRONMENT_NAME)
	.service(SERVICE_NAME)
	.delete({ deleteVolumes: DELETE_VOLUMES });
