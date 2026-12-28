import { ServicePatchType, Snapflow } from '@snapflow/sdk';

const PROJECT_NAME = 'shop';
const ENVIRONMENT_NAME = 'production';
const SERVICE_NAME = 'web';
const FILE_PATH = 'config/production.json';
const CONTENT = JSON.stringify({ featureFlags: { newCheckout: true } });

const snapflow = new Snapflow();

const web = snapflow
	.project(PROJECT_NAME)
	.environment(ENVIRONMENT_NAME)
	.service(SERVICE_NAME);

await web.patches.create({
	type: ServicePatchType.Update,
	filePath: FILE_PATH,
	content: CONTENT,
});

const deployment = await web.deploy();
console.log(deployment.id);
