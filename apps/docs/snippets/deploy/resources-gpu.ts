import { Snapflow } from '@snapflow/sdk';

const PROJECT_NAME = 'shop';
const ENVIRONMENT_NAME = 'production';
const SERVICE_NAME = 'inference';
const GPUS = 1;
const GPU_TYPE = 'rtx_4090';

const snapflow = new Snapflow();

const inference = snapflow
	.project(PROJECT_NAME)
	.environment(ENVIRONMENT_NAME)
	.service(SERVICE_NAME);

await inference.application.update({
	gpu: GPUS,
	gpuType: GPU_TYPE,
	interruptible: false,
});

const deployment = await inference.deploy();
console.log(deployment.id);
