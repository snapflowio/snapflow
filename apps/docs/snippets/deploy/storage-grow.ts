import { Snapflow } from '@snapflow/sdk';

const PROJECT_NAME = 'shop';
const ENVIRONMENT_NAME = 'production';
const SERVICE_NAME = 'web';
const NEW_SIZE_GIB = 50;

const snapflow = new Snapflow();

const web = snapflow
	.project(PROJECT_NAME)
	.environment(ENVIRONMENT_NAME)
	.service(SERVICE_NAME);

const { volume } = await web.storage.dataVolume();
console.log(volume?.sizeGiB, volume?.lastBackupAt);

const { deployment } = await web.storage.growDataVolume({
	sizeGiB: NEW_SIZE_GIB,
});
console.log(deployment?.id);
